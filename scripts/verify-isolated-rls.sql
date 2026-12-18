-- Run only inside maintiva-rls-release-audit. Synthetic fixtures roll back.
BEGIN;
CREATE FUNCTION pg_temp.assert_true(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %', label; END IF; END $$;
CREATE FUNCTION pg_temp.denied(statement text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE statement; RETURN false; EXCEPTION WHEN insufficient_privilege THEN RETURN true; END $$;

DO $$ DECLARE t record; privilege text; BEGIN
  FOR t IN SELECT c.oid,c.relname,c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' LOOP
    PERFORM pg_temp.assert_true(t.relrowsecurity, 'RLS '||t.relname);
    FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
      PERFORM pg_temp.assert_true(NOT has_table_privilege('anon',t.oid,privilege),'anon privilege '||t.relname);
    END LOOP;
    FOREACH privilege IN ARRAY ARRAY['TRUNCATE','REFERENCES','TRIGGER'] LOOP
      PERFORM pg_temp.assert_true(NOT has_table_privilege('authenticated',t.oid,privilege),'unsafe authenticated privilege '||t.relname);
    END LOOP;
    PERFORM pg_temp.assert_true(NOT EXISTS(SELECT 1 FROM aclexplode((SELECT relacl FROM pg_class WHERE oid=t.oid)) WHERE grantee=0),'PUBLIC privilege '||t.relname);
    PERFORM pg_temp.assert_true(NOT EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=t.oid AND a.attnum>0 AND (has_column_privilege('anon',t.oid,a.attnum,'SELECT') OR has_column_privilege('anon',t.oid,a.attnum,'UPDATE'))),'anon column privilege '||t.relname);
  END LOOP;
END $$;

INSERT INTO public."User" (id,email,"updatedAt") VALUES ('00000000-0000-4000-8000-000000000001','isolated-rls@example.invalid',now());
INSERT INTO public."Shop" (id,name,slug,"updatedAt") VALUES ('isolated-a','Isolated A','isolated-a',now()),('isolated-b','Isolated B','isolated-b',now());
INSERT INTO public."ShopMembership" (id,"shopId","userId","updatedAt") VALUES ('isolated-member','isolated-a','00000000-0000-4000-8000-000000000001',now());
INSERT INTO public."Customer" (id,"shopId","firstName","lastName","updatedAt") VALUES ('isolated-ca','isolated-a','QA','A',now()),('isolated-cb','isolated-b','QA','B',now());

SET LOCAL ROLE anon;
SELECT pg_temp.assert_true(pg_temp.denied('SELECT * FROM public."Customer"'),'anonymous read denied');
SELECT pg_temp.assert_true(pg_temp.denied('UPDATE public."Customer" SET notes=NULL'),'anonymous write denied');
RESET ROLE;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public."Customer"),'only own-shop customer visible');
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public."ShopMembership"),'only own-shop memberships visible');
SELECT pg_temp.assert_true((SELECT count(*)=1 FROM public."User"),'only own user visible');
DO $$ DECLARE t record; bad boolean; BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='shopId' LOOP
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I WHERE "shopId"<>%L)',t.table_name,'isolated-a') INTO bad;
    PERFORM pg_temp.assert_true(NOT bad,'foreign shop read '||t.table_name);
  END LOOP;
END $$;
UPDATE public."Customer" SET notes='isolated update' WHERE id='isolated-ca';
SELECT pg_temp.assert_true((SELECT notes='isolated update' FROM public."Customer" WHERE id='isolated-ca'),'same-shop update');
WITH changed AS (UPDATE public."Customer" SET notes='forbidden' WHERE id='isolated-cb' RETURNING id) SELECT pg_temp.assert_true((SELECT count(*)=0 FROM changed),'cross-shop update hidden');
WITH removed AS (DELETE FROM public."Customer" WHERE id='isolated-cb' RETURNING id) SELECT pg_temp.assert_true((SELECT count(*)=0 FROM removed),'cross-shop delete hidden');
SELECT pg_temp.assert_true(pg_temp.denied('UPDATE public."Customer" SET "shopId"=''isolated-b'' WHERE id=''isolated-ca'''),'tenant reassignment denied');
SELECT pg_temp.assert_true(pg_temp.denied('INSERT INTO public."Customer" (id,"shopId","firstName","lastName","updatedAt") VALUES (''isolated-forbidden'',''isolated-b'',''QA'',''B'',now())'),'cross-shop insert denied');
SELECT pg_temp.assert_true(pg_temp.denied('UPDATE public."ShopMembership" SET "isActive"=true'),'membership modification denied');
SELECT pg_temp.assert_true(pg_temp.denied('INSERT INTO public."ShopMembership" (id,"shopId","userId","updatedAt") VALUES (''escalation'',''isolated-b'',''00000000-0000-4000-8000-000000000001'',now())'),'membership self-assignment denied');
INSERT INTO public."Customer" (id,"shopId","firstName","lastName","updatedAt") VALUES ('isolated-new','isolated-a','QA','New',now());
DELETE FROM public."Customer" WHERE id='isolated-new';
RESET ROLE;
UPDATE public."ShopMembership" SET "isActive"=false WHERE id='isolated-member';
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public."Customer"),'inactive member denied');
RESET ROLE;
SET LOCAL request.jwt.claim.sub='';
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true((SELECT count(*)=0 FROM public."Customer"),'missing auth uid denied');
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT pg_temp.assert_true((SELECT count(*)>=2 FROM public."Customer"),'backend retains data access');
UPDATE public."Customer" SET notes='backend' WHERE id='isolated-ca';
RESET ROLE;
ROLLBACK;
SELECT 'PASS: RLS, grants, anonymous denial, tenant isolation, membership protection, backend access';
