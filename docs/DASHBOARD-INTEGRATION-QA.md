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

## Core shop workflow follow-up

- Dashboard request rows now show customer, vehicle, requested services, shop-local
  time and estimated value, with direct Approve and Decline actions. Approval uses
  the existing capacity-checked request conversion, not a new booking system.
- Confirmed upcoming bookings include vehicle identity. Passed confirmed visits
  prompt completion; elapsed time alone never completes an appointment.
- Dashboard and Appointments share one completion dialog. New mileage and invoice
  fields start blank. The previous odometer reading is reference text only.
- Authenticated completion saves the appointment, deterministic service history,
  optional dated mileage reading, maintenance baselines and existing prediction
  recalculation in one transaction. Shop and vehicle locks serialize retries.
  Repeated completion cannot overwrite recorded mileage or invoice amounts.
- Missing mileage creates a persistent reminder derived from the saved visit
  history. Later mileage entry preserves the original service date and invoice.
- Reschedule reuses shop-local time and server capacity/vehicle-conflict checks;
  no-show records the outcome without fabricating work, mileage or revenue.
- Actual optional invoice revenue stays on the appointment. Estimated service
  prices are not copied into actual completed revenue or service history revenue.
- Demo mode exercises the same validation/prediction helpers with example state;
  it is not evidence of Supabase persistence. Authenticated writes use the existing
  server mutation route and active-shop context.
- Approval creates an editable, local-only confirmation draft. It is not saved as
  outreach, queued, or sent. Alternate-time request proposals and persistent
  confirmation delivery remain incomplete. Existing manual contact remains.
- Predictions recalculate after completion. A scheduled monitoring/reminder worker
  and recurring opportunity reopening are not implemented by this change.

### Follow-up verification

- 43 test files / 330 tests pass, including demo and mocked server completion,
  repeat saves, missing mileage resolution, odometer conflicts, invalid status/date
  and shop scope. These tests do not establish real database rollback/concurrency.
- Lint passes. Production build is run with migrations disabled.
- Authenticated preview, desktop/mobile visual checks, refresh/relogin persistence
  and live cross-shop/concurrency checks remain manual QA requirements. Browser
  security restrictions prevented automated visual verification.
- No production deployment, migration application or SMS send was performed.
