-- Read-only verification. No fixtures, DDL, or application writes.
BEGIN READ ONLY;
DO $$
DECLARE t record; member record; privilege text; bad boolean;
  expected bigint; actual bigint; checked integer := 0;
BEGIN
  FOR t IN SELECT c.oid,c.relname,c.relrowsecurity,c.relacl FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' LOOP
    IF NOT t.relrowsecurity THEN RAISE EXCEPTION 'RLS disabled: %',t.relname; END IF;
    FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
      IF has_table_privilege('anon',t.oid,privilege) THEN RAISE EXCEPTION 'Anonymous privilege: %',t.relname; END IF;
    END LOOP;
    IF EXISTS(SELECT 1 FROM aclexplode(t.relacl) WHERE grantee=0) THEN RAISE EXCEPTION 'PUBLIC grant: %',t.relname; END IF;
    FOREACH privilege IN ARRAY ARRAY['TRUNCATE','REFERENCES','TRIGGER'] LOOP
      IF has_table_privilege('authenticated',t.oid,privilege) THEN RAISE EXCEPTION 'Unsafe authenticated privilege: %',t.relname; END IF;
    END LOOP;
    IF EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=t.oid AND a.attnum>0
      AND (has_column_privilege('anon',t.oid,a.attnum,'SELECT') OR has_column_privilege('anon',t.oid,a.attnum,'UPDATE'))) THEN
      RAISE EXCEPTION 'Anonymous column privilege: %',t.relname;
    END IF;
  END LOOP;
  FOREACH privilege IN ARRAY ARRAY['INSERT','UPDATE','DELETE'] LOOP
    IF has_table_privilege('authenticated','public."ShopMembership"',privilege) THEN RAISE EXCEPTION 'Membership write privilege'; END IF;
  END LOOP;
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
    PERFORM 1 FROM public."Customer" LIMIT 1;
    RAISE EXCEPTION 'Anonymous SELECT unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  EXECUTE 'RESET ROLE';

  FOR member IN SELECT DISTINCT "userId" FROM public."ShopMembership" WHERE "isActive" LOOP
    SELECT count(*) INTO expected FROM public."Customer" WHERE "shopId" IN
      (SELECT "shopId" FROM public."ShopMembership" WHERE "userId"=member."userId" AND "isActive");
    PERFORM set_config('request.jwt.claim.sub',member."userId",true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    SELECT count(*) INTO actual FROM public."Customer";
    IF actual<>expected THEN RAISE EXCEPTION 'Authorized customer count mismatch'; END IF;
    FOR t IN SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='shopId' LOOP
      EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I WHERE NOT public.maintiva_is_shop_member("shopId"))',t.table_name) INTO bad;
      IF bad THEN RAISE EXCEPTION 'Tenant visibility leak: %',t.table_name; END IF;
    END LOOP;
    EXECUTE 'RESET ROLE';
    checked := checked+1;
  END LOOP;
  IF checked=0 THEN RAISE EXCEPTION 'No active memberships tested'; END IF;
  PERFORM set_config('request.jwt.claim.sub','',true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT EXISTS(SELECT 1 FROM public."Customer") INTO bad;
  IF bad THEN RAISE EXCEPTION 'Missing auth identity exposed customer records'; END IF;
  EXECUTE 'RESET ROLE';
  EXECUTE 'SET LOCAL ROLE service_role';
  PERFORM count(*) FROM public."Customer";
  PERFORM count(*) FROM public."Vehicle";
  PERFORM count(*) FROM public."Appointment";
  EXECUTE 'RESET ROLE';
END $$;
SELECT 'PASS: production RLS, grants, anonymous denial, active-member tenant visibility, membership write denial, backend access' AS result;
COMMIT;
