# Final shop workflow UX

## Pilot refinement (December 24, 2026)

- Primary navigation is Dashboard, Booking Calendar, Customers & Vehicles, Retention Activity, Results. Settings is separated below the daily destinations.
- `/retention` reuses the opportunity review and communication-history components. Upcoming Maintenance, Outreach Activity, and Needs Review preserve existing records and actions. `/campaigns` preserves all query parameters through a redirect; `/messages` redirects to Outreach Activity.
- Needs Review derives exceptions from existing mileage confidence/history, consent, and delivery/response records. It does not send or schedule messages. Normal eligibility is computed using existing logic; there is still no background delivery worker.
- Dashboard adds a reporting-period control and grouped communication failures/responses. Existing completion supports Mileage Needed, performed-service confirmation, and actual invoice amounts.
- Results separates other/unverified jobs and amounts, adds six monthly recorded-result rows, and preserves CSV/print. No attribution or revenue records were rewritten.
- Removed legacy client-side attribution inference from `source=AUTOMATION` alone. Verified reporting requires explicit Maintiva attribution, excludes imported source records, and requires a persisted opportunity/booking relationship, accepted request conversion, or matched recorded outreach.

### Read-only revenue audit

The linked database reproduced $32,150 from ten December completed jobs for ten customers. All had opportunity links and explicit Maintiva attribution. Across all months, 14 Maintiva completions had $32,842.96 recorded; three imported completions had $848.93 and are separate. December currently has one generated Maintiva appointment and two manually recorded contacts; the earlier one-contact/two-scheduled screenshot is not the current snapshot. Completions, creation dates, scheduled dates, and contacts are distinct cohorts, so the UI does not present them as a funnel. Manual contact is not proof of provider delivery. No figures were adjusted to force consistency.

### Validation and remaining gate

- 340 tests in 44 files passed, including appointment approval/capacity, completion with and without mileage, mileage forecasts, attribution, tenant authorization, and timezone regressions. TypeScript, lint, and production build passed.
- Desktop/mobile local walkthrough verified unified navigation, Needs Review, communication history, explicit disabled delivery, and legacy exact-opportunity redirects preserving snooze state. Prior demo completion verified the recorded mileage/revenue flow.
- Full seven-step authenticated request-to-approval walkthrough on the new preview remains a manual release gate. Automated coverage is not represented as that manual test. Production was used for read-only aggregate/security audits only, not mutation testing.
- No migrations, production merge, SMS/email sends, or new background automation were performed.

## Scope

- Overview emphasizes recorded Business Brought Back and existing attention actions.
- Opportunities retains `/campaigns` and exact opportunity links, with Ready for Outreach, Scheduled / Contacted, and Snoozed views. Mileage reliability is explicit.
- Messages separates attention from activity and labels drafts/simulation as not sent.
- Results emphasizes four actual-business metrics, preserves CSV/print, and separates estimates. Generation uses creation date consistently with Overview; conversion requires a preceding contact on the same opportunity.
- Settings groups existing routes under Shop Setup, Booking Rules, Communication, and Administration.
- Bookings, database schema, authorization, capacity validation, prediction algorithms, and messaging feature flags are unchanged.

## Verification

- TypeScript, lint, 335 tests across 43 files, and production build passed. Build migration execution was explicitly disabled.
- Existing automated coverage includes request approval, appointment completion, mileage recalculation, capacity, and tenant authorization.
- Read-only production RLS verification passed: anonymous denial, active-member tenant visibility, restricted membership writes, and backend access. No production data or policies were modified.
- Local demo desktop/mobile checks covered Overview, Results, opportunity review, blocked sending, snoozing, Messages, Settings, and the preserved Bookings agenda.
- Demo completion with mileage 55,000 and recorded invoice $125 updated Overview and Results to one completed job and $125. Demo figures remain explicitly labeled.
- Mobile opportunity review showed stale-mileage warning alongside the draft and disabled sending for missing consent/disconnected provider. Snoozing moved the record out of review.
- Checked page width at 390px and 1280px without document overflow. Screenshots are saved in the workspace's `ux-preview` directory.

## Remaining manual and unavailable behavior

- Authenticated preview mutation testing remains for the shop owner before merge. Local demo verification is not a claim of production end-to-end mutation testing.
- Advisors still approve requests, review exceptions/outreach, and record visit completion, mileage, and actual revenue.
- Live SMS, automatic outreach, and live email delivery remain disabled. Two-way provider messaging is not operational.
- Existing recommendation evaluation is reused; this change does not introduce a scheduled background worker.
- No migrations or production deployment are included. Keep the PR draft pending preview review.
