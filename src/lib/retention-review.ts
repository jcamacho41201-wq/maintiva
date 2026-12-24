import type { DemoState } from "@/lib/demo-data";
import type { RevenueOpportunity } from "@/lib/revenue-recovery";
import { canSendSmsToCustomer } from "@/lib/contact-workflow";
import { calendarDaysBetween } from "@/lib/forecast-dates";
import { stateForecastAsOfDate } from "@/lib/demo-calculations";

// Review signals only: server consent and booking checks remain authoritative.
export function opportunityReviewReasons(state: DemoState, item: RevenueOpportunity) {
  if (item.shopId !== state.shop.id || !["IDENTIFIED", "CONTACTED", "RESPONDED"].includes(item.stage) || item.outreachStatus === "SNOOZED") return [];
  const reasons: string[] = [];
  if (item.forecastMileage == null || item.forecastMileageKind === "LEGACY") reasons.push("Mileage needs verification");
  if (item.forecastMileageConfidence === "LOW") reasons.push("Low-confidence prediction");
  if (item.latestKnownDate && calendarDaysBetween(item.latestKnownDate.slice(0, 10), stateForecastAsOfDate(state)) > 180) reasons.push("Older mileage record");
  if (!item.lastServiceDate) reasons.push("Service history needs review");
  const customer = state.customers.find((value) => value.id === item.customerId && value.shopId === state.shop.id);
  if (customer) {
    const eligibility = canSendSmsToCustomer(customer);
    if (!eligibility.allowed) reasons.push(eligibility.reason ?? "SMS eligibility needs review");
  } else reasons.push("Customer unavailable");
  return reasons;
}
