import { describe, expect, it } from "vitest";
import { createInitialDemoState } from "@/lib/demo-data";
import { dashboardSummary, dashboardAvailability } from "@/lib/dashboard";
import { readFileSync } from "node:fs";

const now = new Date("2026-12-17T12:00:00Z");
function fixture() {
  const state = createInitialDemoState();
  state.shop.timezone = "America/New_York";
  state.appointmentRequests = [];
  state.appointments = [{ ...state.appointments[0], shopId: state.shop.id, createdAt: "2026-12-01T12:00:00Z", scheduledStart: "2026-12-18T14:00:00Z", scheduledEnd: "2026-12-18T15:00:00Z", attributionSource: "MAINTIVA_OUTREACH", status: "CONFIRMED", totalLaborHours: 1 }];
  return state;
}

describe("dashboard attribution and capacity", () => {
  it("counts creation month, not appointment month, and excludes other shops and manual jobs", () => {
    const state = fixture();
    const base = state.appointments[0];
    state.appointments = [base, { ...base, id: "old", createdAt: "2026-11-30T12:00:00Z" }, { ...base, id: "manual", attributionSource: "MANUAL_SHOP_ENTRY" }, { ...base, id: "other", shopId: "other" }, { ...base, id: "unknown", createdAt: undefined }];
    expect(dashboardSummary(state, now).appointmentsGenerated).toBe(1);
    expect(dashboardSummary(state, now).upcoming.map((item) => item.id)).not.toContain("manual");
  });
  it("never turns booking estimates or missing revenue into recovered revenue", () => {
    const state = fixture();
    const base = state.appointments[0];
    state.appointments = [{ ...base, status: "COMPLETED", completedAt: "2026-12-10", completedRevenueCents: 12000 }, { ...base, id: "missing", status: "COMPLETED", completedAt: "2026-12-10", completedRevenueCents: undefined }, { ...base, id: "outside-month", status: "COMPLETED", completedAt: "2026-12-01T02:00:00Z", completedRevenueCents: 99000 }];
    expect(dashboardSummary(state, now)).toMatchObject({ recoveredRevenueCents: 12000, missingRevenueCount: 1, completedCount: 2 });
  });
  it("shows service-specific full/open/unavailable states and excludes closed or other-shop blocks", () => {
    const state = fixture();
    const service = state.services[0];
    service.estimatedLaborMinutes = 60;
    state.smartMaintenanceBlockBlackouts = [];
    state.smartMaintenanceBlocks = [{ id: "block", shopId: state.shop.id, name: "Oil window", description: "", isActive: true, timezone: state.shop.timezone, daysOfWeek: [5], startMinute: 540, endMinute: 600, serviceDefinitionIds: [service.id], maxVehicles: 1, maxLaborMinutes: 60, minimumNoticeMinutes: 0, maximumHorizonDays: 30, slotIntervalMinutes: 30, approvalRequired: true, internalNotes: "", createdAt: now.toISOString(), updatedAt: now.toISOString() }];
    const appointmentsBefore = JSON.stringify(state.appointments);
    expect(dashboardAvailability(state, now).rows[0].days[1].status).toBe("FULL");
    state.appointments[0].status = "CANCELLED";
    expect(dashboardAvailability(state, now).rows[0].days[1].status).toBe("OPEN");
    const appointment = state.appointments[0];
    state.appointmentRequests = [{
      id: "request", shopId: state.shop.id, customerId: appointment.customerId,
      vehicleId: appointment.vehicleId, opportunityId: "opportunity", requestLinkId: "link",
      smartMaintenanceBlockId: "block", requestedStart: appointment.scheduledStart,
      requestedEnd: appointment.scheduledEnd, shopTimezone: state.shop.timezone,
      totalLaborMinutes: 60, estimatedRevenueCents: 10000, status: "PENDING",
      source: "MAINTENANCE_REQUEST_LINK", expiresAt: "2026-12-20T12:00:00Z",
      customerSubmittedAt: now.toISOString(), createdAt: now.toISOString(), updatedAt: now.toISOString(), services: [],
    }];
    expect(dashboardAvailability(state, now).rows[0].days[1].status).toBe("FULL");
    state.appointmentRequests[0].status = "ALTERNATE_PROPOSED";
    state.appointmentRequests[0].requestedStart = "2026-12-18T20:00:00Z";
    state.appointmentRequests[0].requestedEnd = "2026-12-18T21:00:00Z";
    state.appointmentRequests[0].alternateProposedStart = appointment.scheduledStart;
    state.appointmentRequests[0].alternateProposedEnd = appointment.scheduledEnd;
    expect(dashboardAvailability(state, now).rows[0].days[1].status).toBe("FULL");
    state.appointmentRequests[0].finalAppointmentId = "converted";
    expect(dashboardAvailability(state, now).rows[0].days[1].status).toBe("OPEN");
    state.appointmentRequests[0].finalAppointmentId = undefined;
    state.appointmentRequests[0].expiresAt = "2026-12-16T12:00:00Z";
    expect(dashboardAvailability(state, now).rows[0].days[1].status).toBe("OPEN");
    expect(dashboardAvailability(state, now).rows[0].days[0].status).toBe("UNAVAILABLE");
    state.smartMaintenanceBlocks[0].isActive = false;
    expect(dashboardAvailability(state, now).rows).toEqual([]);
    state.appointments[0].status = "CONFIRMED";
    expect(JSON.stringify(state.appointments)).toBe(appointmentsBefore);
    state.smartMaintenanceBlocks[0].isActive = true;
    state.smartMaintenanceBlocks[0].shopId = "other";
    expect(dashboardAvailability(state, now).rows).toEqual([]);
  });
  it("keeps capacity writers serialized and block edits non-destructive", () => {
    const pilot = readFileSync("src/lib/pilot-state.ts", "utf8");
    const requests = readFileSync("src/lib/appointment-request-workflow.ts", "utf8");
    expect(requests).toContain("booking-capacity:${link.shopId}");
    expect(requests).toContain("booking-capacity:${context.shopId}");
    expect(pilot).toContain("validateManualBlockCapacity(tx");
    expect(pilot).toContain("serviceDefinitionId: { notIn: serviceDefinitionIds }");
    expect(pilot).toContain("zonedTimeToUtc(input.date, hour * 60 + minute, context.shopTimezone)");
  });
});
