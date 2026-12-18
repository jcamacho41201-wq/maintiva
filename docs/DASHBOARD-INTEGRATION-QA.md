# Dashboard prototype integration

Development branch: `codex/dashboard-prototype-integration`, based on the existing
retention branch at `6df2c5e`. No production merge or database migration.

## Changes

- Prototype-inspired monthly revenue band, completed jobs, generated appointments,
  attention items, upcoming attributed bookings, and seven-day service availability.
- Monthly appointment counts use existing database `createdAt`, not scheduled date.
  Missing creation dates are not guessed. Revenue uses recorded completed revenue;
  missing revenue is excluded and reported, estimates remain labeled estimates.
- Demo workspaces explicitly label example revenue and bookings.
- Existing Smart Maintenance Blocks, service associations, blackouts and requests
  supply availability. Preview shows the earliest available time per service/day,
  not an additive daily capacity total. Full and unavailable are distinct states.
- Window actions read Add booking window / Save window / Close window. Closing
  archives the block; existing appointments are not deleted. Edits preserve unchanged
  service associations referenced by request links.
- Shared shop transaction locks serialize request submission, acceptance, manual
  booking, window edits/closure, and blackout saves. Manual booking checks overlapping
  vehicle appointments and controlled-window capacity, using the shop timezone.
- A manual booking without a linked retention opportunity is not attributed to
  Maintiva. No historical attribution was backfilled.
- Customer records, histories, predictions, campaign review and appointments remain.
  No SMS provider, scheduler or production automation was enabled.

## Verification

- Lint passed.
- Tests passed: 41 files, 320 tests, including new dashboard and server capacity tests.
- Follow-up: dashboard availability now uses the shared request commitment helper,
  including alternate-time holds and excluding expired/converted requests. Expanded
  regression assertions cover these transitions; all 320 tests still pass.
- Production build and TypeScript passed with migrations explicitly disabled.
- Browser observation was blocked by the browser security policy. No workaround
  was attempted. Desktop/mobile visual and authenticated mutation QA remain pending.
- Capacity tests use mocked database inputs; they do not establish live PostgreSQL
  concurrent-transaction behavior. Run isolated concurrency tests before release.

## Release blockers / manual QA

- Previously identified core-table RLS drift remains unresolved. The existing
  security migration is for review only and has not been applied.
- Verify desktop/mobile layout and request approval navigation in preview.
- Create, edit and close a QA window; confirm existing appointments persist.
- Verify request acceptance, cancellation and completion, refresh persistence,
  cross-shop denial, same-slot concurrent requests and recorded revenue totals.
- Removing a service referenced by an existing request link is still constrained
  by the database; close the old window and create a new one instead.
- Future automatic scheduling, inbound SMS and provider activation remain out of
  scope. Old customer self-scheduling remains unchanged/disabled.
