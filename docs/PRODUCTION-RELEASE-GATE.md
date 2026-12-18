# Production release gate

Prepared December 18, 2026. Production migration was explicitly approved and
successfully applied on December 18. PR merges follow verified security repair.
Release order after explicit migration approval: repair and verify production,
merge PR 31, retarget/update PR 32 against main, rerun checks, then merge PR 32.
Both merges can trigger Vercel production builds; neither may precede security
verification. Automated SMS must remain disabled.

## Exact migration

`supabase/migrations/20261105120000_restore_tenant_rls_and_grants.sql`

SHA-256: `ad2baec0b2e0c22887550abdc0c817202671e4c7c772126b95de415cedf4748c`

The file is unchanged from isolated testing. It enables missing RLS, creates
member-scoped policies, removes anon/PUBLIC table access and authenticated
TRUNCATE/REFERENCES/TRIGGER privileges, and preserves backend DML access.
User, Shop, ShopMembership and AuditLog writes remain backend-only. It also
restricts browser access to _prisma_migrations. No application rows are changed.
Unexpected policies or helper ownership fail the transaction rather than being
silently replaced. No migration queue or migration-history repair is authorized.

## Verified preparation

- Fresh linked production schema dump is byte-identical to the restored baseline.
- Isolated Supabase PostgreSQL 17.6 container has no network or published ports.
- Restore used local `supabase_admin`; no production constraints were disabled.
- All 26 public tables / 5,640 rows match backup COPY content, not just counts.
- All public foreign-key relationships pass orphan checks after restoration.
- Repeated execution of the exact migration succeeds on the isolated database.
- Real PostgreSQL role tests pass: anonymous read/write and column access denied;
  PUBLIC table grants absent; authenticated destructive grants absent; own-shop
  CRUD allowed; other-shop reads/updates/deletes hidden; foreign-shop inserts and
  shop reassignment denied; membership self-assignment denied; inactive/missing
  auth identity denied; service_role reads/writes preserved. Fixtures roll back.
- TypeScript, lint, all 330 automated tests and production build pass. Tests cover
  approval, capacity, completion/mileage, prediction and revenue logic; server
  workflow tests use mocked database calls, not live authenticated browser actions.
- Existing production /api/health returns HTTP 200, database ok.
- Local .env points to localhost; it is not evidence of the Vercel runtime role.
  Authenticated production access and desktop/mobile verification must be checked
  after repair and deployment. No production mutation smoke test was performed.

## Backup and recovery

Private backup directory: `~/Desktop/maintiva-release-backup-2026-12-18/`.
Keep all backups private, outside Git. The data dump contains sensitive records.

| File | SHA-256 |
| --- | --- |
| schema.sql | 303a7f2ff7c5b3ca3ba07e35a88df10e741914a0e8554ea1272c858663f47aad |
| data.sql | 7ac79b49bd9705219269e0bcd46dd3e6af2c36b385f04da8ff11a75dc24e596c |
| public-data.sql | af1e2511bc0d0181e4e9889b07495e8a3090c6b1b51f9c13dd99b850fac57bdc |

Public application schema/data restoration was verified. The full auth/storage
data dump is retained but its restoration into matching managed auth/storage
schemas has not been rehearsed. This is not a claim of full-project PITR coverage.
Backups capture their export time, not subsequent production writes.

Verified isolated restore sequence (never run against production):

1. Restore schema.sql into a fresh offline Supabase PostgreSQL 17.6 instance with
   `psql -v ON_ERROR_STOP=1 --single-transaction`.
2. Restore public-data.sql as local supabase_admin with
   `PGOPTIONS='-c session_replication_role=replica'` for that restore session only.
   This handles the pre-existing circular foreign keys; reconnect normally after.
3. Run `node scripts/verify-isolated-restore.mjs <path-to-public-data.sql>` against
   the fixed offline container name maintiva-rls-release-audit. It validates every
   backed-up public row and every FK relationship without printing row contents.
4. Apply the exact migration to that offline instance, then run
   scripts/verify-isolated-rls.sql there. Recheck content afterward.

For production: take another fresh private backup immediately before an approved
apply if records have changed. Stop writes during an emergency recovery; restore
into an isolated instance and reconcile post-backup writes first. Never overwrite
live tables or restore the old insecure grants blindly. A failed migration rolls
back its own transaction; a committed policy regression requires a reviewed narrow
forward correction, not a database reset or indiscriminate data restore.

## Approval boundary

Approved production application completed with exit code 0. The read-only
`scripts/verify-production-rls.sql` passed against the linked production project,
including effective grants, anonymous SELECT denial, all active members' own-shop
customer counts and cross-shop visibility checks, absent-identity denial,
membership write privileges and backend reads. No test records were inserted.
Customer (422), Vehicle (427) and Appointment (286) counts and full-row content
fingerprints are identical before/after. Production health remains HTTP 200.
Migration history was not repaired and no other migration was applied.

The approved command applied this one file to linked project
`eztwyngcbksdbiccxoyx` using:

```sh
supabase db query --linked --file supabase/migrations/20261105120000_restore_tenant_rls_and_grants.sql
```

Afterward verify unchanged row counts, effective table/column privileges, RLS and
policy definitions, anonymous denial, authenticated tenant isolation, membership
protection and authorized application access. Do not run the synthetic fixture
script on production. Stop on any failure. No merge/deploy until these checks pass.
