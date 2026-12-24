import type { DemoState } from "@/lib/demo-data";
import { readyForOutreach, retentionType } from "@/lib/retention";
import type { RevenueOpportunity } from "@/lib/revenue-recovery";
import { calendarDaysBetween } from "@/lib/forecast-dates";

export function opportunityMileageLabel(item: RevenueOpportunity, asOf: string) {
  if (item.forecastMileageKind === "UNAVAILABLE" || item.forecastMileage == null) return "Mileage unavailable · Review service history";
  const stale = item.latestKnownDate && calendarDaysBetween(item.latestKnownDate.slice(0, 10), asOf) > 180;
  if (stale) return "Older mileage record · Verify before outreach";
  if (item.forecastMileageKind === "ESTIMATED") return `Estimated mileage · ${item.forecastMileageConfidence?.toLowerCase() ?? "unknown"} confidence`;
  if (item.forecastMileageKind === "LEGACY") return "Undated mileage · Verify before outreach";
  return "Recorded mileage";
}

export function isScheduledOrContacted(item: RevenueOpportunity) {
  return item.outreachStatus !== "SNOOZED" && ["CONTACTED", "RESPONDED", "BOOKED"].includes(item.stage);
}

export function needsReviewOpportunities(state: DemoState) {
  return readyForOutreach(state).flatMap((group) => group.opportunities);
}

export function matchesCampaign(opportunity: RevenueOpportunity, category: string, capacityIds: Set<string>) {
  if (category === "maintenance") return retentionType(opportunity) === "Due Service";
  if (category === "deferred") return retentionType(opportunity) === "Deferred Work";
  if (category === "reactivation") return opportunity.source === "REACTIVATION" || opportunity.daysOverdue >= 30 && opportunity.forecastMileageConfidence !== "LOW";
  if (category === "capacity") return capacityIds.has(opportunity.id);
  return true;
}

export function campaignReviewUrl(params: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const key of ["campaign", "vehicle", "opportunity", "view"]) {
    const value = params[key];
    if (typeof value === "string" && value) query.set(key, value);
  }
  return `/campaigns${query.size ? `?${query}` : ""}`;
}
