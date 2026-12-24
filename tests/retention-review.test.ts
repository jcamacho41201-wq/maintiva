import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createInitialDemoState } from "@/lib/demo-data";
import { retentionOpportunities } from "@/lib/retention";
import { opportunityReviewReasons } from "@/lib/retention-review";
import { messageStatus } from "@/lib/message-activity";

describe("pilot retention review", () => {
  it("surfaces consent and unreliable mileage without changing opportunity records", () => {
    const state = createInitialDemoState();
    const opportunity = retentionOpportunities(state).find((item) => item.stage === "IDENTIFIED")!;
    const customer = state.customers.find((item) => item.id === opportunity.customerId)!;
    customer.smsConsentStatus = "UNKNOWN";
    const item = { ...opportunity, forecastMileage: undefined, lastServiceDate: undefined };
    expect(opportunityReviewReasons(state, item)).toContain("Mileage needs verification");
    expect(opportunityReviewReasons(state, item)).toContain("SMS consent not recorded");
    expect(opportunityReviewReasons(state, { ...item, shopId: "other" })).toEqual([]);
    expect(opportunityReviewReasons(state, { ...item, outreachStatus: "SNOOZED" })).toEqual([]);
  });
  it("does not call manual communication provider-confirmed delivery", () => {
    const record = createInitialDemoState().outreachRecords[0];
    expect(messageStatus({ ...record, status: "MANUALLY_SENT", smsDeliveryStatus: undefined, smsFailureCode: undefined })).toContain("Delivery unverified");
    expect(messageStatus({ ...record, smsDeliveryStatus: "SENT", smsFailureCode: undefined })).toBe("sent");
  });
  it("retains old entry points and exact opportunity query parameters", () => {
    const legacy = readFileSync("src/app/campaigns/page.tsx", "utf8");
    expect(legacy).toContain("query.append(key, entry)");
    expect(legacy).toContain("/retention?");
    expect(readFileSync("src/app/messages/page.tsx", "utf8")).toContain("/retention?tab=outreach");
    const page = readFileSync("src/app/retention/page.tsx", "utf8");
    for (const name of ["Upcoming Maintenance", "Outreach Activity", "Needs Review"]) expect(page).toContain(name);
  });
});
