# Mileage recalculation regression

## Diagnosis

Read-only inspection of the matching production readings found 10,000 miles on
June 24, 2026 and 15,000 on August 24, 2026. Both were verified and included.
The persisted annual estimate was already 29,918 (5,000 / 61 * 365, rounded),
not 12,000. The service assignments had no completed-service dates or mileages.
Those missing baselines prevent a trustworthy service threshold and due date.
An odometer observation must not be substituted for completed service history.

The mutation persists the dated reading, recalculates the driving profile and
synchronizes opportunities in a transaction, then returns fresh application
state. Forecast getters also calculate from the readings. No cache workaround
or change to the driving-rate algorithm is needed.

An additional entry bug treated valid older readings as corrections and could
overwrite the latest odometer. Historical readings now retain the latest fact.
Conflicting same-day and implausible readings are flagged for review and do not
replace that fact. Shop authorization and existing service records are retained.

## Reproduction and results

Dedicated synthetic vehicle tests use these fixed dates:

| Scenario | Before | After second reading |
| --- | --- | --- |
| Annual estimate | 12,000 | 29,918 |
| Estimated mileage on August 24 | 12,005 | 15,000 |
| Estimated mileage on December 24 | n/a | 25,000 |
| Missing service baseline | No reliable due date | Still no reliable due date; explicit explanation |

A separate fixture has an actual oil-service baseline of 15,000 on August 24,
a 3,000-mile interval and a six-month interval. Adding the June historical
reading moves the predicted mileage due date from November 24 to September 30.
The mileage threshold stays 18,000; the time-based deadline stays February 24,
2027. Repeated opportunity calculations retain exactly one stable opportunity.

Regression coverage includes mutation persistence through mocked Prisma,
out-of-order entry, duplicates, same-day conflicts, decreasing/implausible
readings, missing baselines, separate vehicles and tenant rejection. This is
not a claim of a live database write test.

Local demo browser QA also verified the two dated readings, 29,918 annual miles,
and estimated 25,164 miles on December 26. An automation-entered date initially
remained today's date; that local-only reading was excluded and the August date
was confirmed before resubmitting. No production records were changed.

## Release gate

- TypeScript, lint, 338 tests (45 files), and production build passed.
- No migration, production mutation, SMS send, or production deployment.
- Preview should receive authenticated manual QA before merge.
- Shop staff must supply actual completed-service baselines where absent.
- This branch targets main independently of the separate UI redesign draft;
  reconcile moved queue components when integrating that draft.
