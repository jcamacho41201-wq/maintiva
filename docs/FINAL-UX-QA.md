# Final shop workflow UX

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
