import { describe, expect, it } from "vitest";
import { createInitialDemoState } from "@/lib/demo-data";
import { appointmentCompletionSchema, appointmentNeedsMileage, changeDemoAppointment, completeDemoAppointmentVisit, completionReviewAppointments } from "@/lib/appointment-completion";
import { dashboardSummary } from "@/lib/dashboard";
import { resolveVehicleForecastMileage } from "@/lib/demo-calculations";

const now = new Date("2026-12-18T20:00:00Z");
function fixture() {
  const state = createInitialDemoState();
  const vehicle = state.vehicles[0];
  const record = state.maintenanceRecords.find((item) => item.vehicleId === vehicle.id)!;
  state.appointments = [{ id: "visit", shopId: state.shop.id, customerId: vehicle.customerId, vehicleId: vehicle.id, maintenanceRecordIds: [record.id], serviceNames: [record.serviceName], createdAt: "2026-12-17T12:00:00Z", scheduledStart: "2026-12-18T14:00:00Z", scheduledEnd: "2026-12-18T15:00:00Z", status: "CONFIRMED", totalPriceCents: 50000, totalLaborHours: 1, source: "AUTOMATION", attributionSource: "MAINTIVA_OUTREACH", notes: "" }];
  state.mileageReadings = [{ id: "previous", shopId: state.shop.id, vehicleId: vehicle.id, readingMileage: 57000, readingDate: "2026-06-18", source: "SHOP_MANUAL_ENTRY", verificationStatus: "VERIFIED", anomalyStatus: "NONE", includedInForecast: true }];
  state.serviceRecords = [];
  state.appointments[0].opportunityId = `opp-${record.id}`;
  state.forecastAsOfDate = "2026-12-18";
  state.smartMaintenanceBlocks = [];
  state.smartMaintenanceBlockBlackouts = [];
  return state;
}
describe("simple appointment completion lifecycle", () => {
  it("only prompts passed confirmed visits, not future, cancelled or no-show jobs", () => {
    const state = fixture();
    const appointment = state.appointments[0];
    state.appointments.push({ ...appointment, id: "future", scheduledEnd: "2026-12-20" }, { ...appointment, id: "cancelled", status: "CANCELLED" }, { ...appointment, id: "no-show", status: "NO_SHOW" });
    expect(completionReviewAppointments(state, now).map((item) => item.id)).toEqual(["visit"]);
  });
  it("completes a visit, saves dated history and mileage, recalculates the existing profile and records only actual revenue", () => {
    const state = fixture();
    const result = completeDemoAppointmentVisit(state, { appointmentId: "visit", completedAt: "2026-12-18", mileage: 63000, completedRevenueCents: 12000 }, now);
    expect(result.appointments[0].status).toBe("COMPLETED");
    expect(result.serviceRecords[0]).toMatchObject({ mileage: 63000, completedAt: "2026-12-18", priceCents: 0 });
    expect(result.mileageReadings[0].readingMileage).toBe(57000);
    expect(result.mileageReadings).toHaveLength(2);
    expect(result.drivingProfiles.find((item) => item.vehicleId === result.appointments[0].vehicleId)?.calculatedAnnualMileage).toBeGreaterThan(0);
    expect(resolveVehicleForecastMileage(result, result.vehicles[0]).mileage).toBe(63000);
    expect(dashboardSummary(result, now).recoveredRevenueCents).toBe(12000);
    expect(completionReviewAppointments(result, now)).toHaveLength(0);
    expect(state.serviceRecords).toHaveLength(0);
  });
  it("keeps missing mileage actionable and never assumes estimated revenue", () => {
    let state = completeDemoAppointmentVisit(fixture(), { appointmentId: "visit", completedAt: "2026-12-18" }, now);
    expect(appointmentNeedsMileage(state, state.appointments[0])).toBe(true);
    expect(dashboardSummary(state, now)).toMatchObject({ recoveredRevenueCents: 0, missingRevenueCount: 1 });
    expect(state.mileageReadings).toHaveLength(1);
    state = completeDemoAppointmentVisit(state, { appointmentId: "visit", completedAt: "2026-12-18", mileage: 63000 }, now);
    expect(appointmentNeedsMileage(state, state.appointments[0])).toBe(false);
    expect(state.serviceRecords).toHaveLength(1);
    expect(state.mileageReadings).toHaveLength(2);
  });
  it("repeated completion cannot duplicate visits or replace recorded mileage and revenue", () => {
    const input = { appointmentId: "visit", completedAt: "2026-12-18", mileage: 63000, completedRevenueCents: 10000 };
    const once = completeDemoAppointmentVisit(fixture(), input, now);
    const twice = completeDemoAppointmentVisit(once, { ...input, mileage: 64000, completedRevenueCents: 90000 }, now);
    expect(twice).toBe(once);
  });
  it("rejects odometer reversal, invalid input, future completion and foreign appointments", () => {
    expect(() => completeDemoAppointmentVisit(fixture(), { appointmentId: "visit", completedAt: "2026-12-18", mileage: 100 }, now)).toThrow(/mileage/i);
    expect(() => completeDemoAppointmentVisit(fixture(), { appointmentId: "visit", completedAt: "2026-12-19" }, now)).toThrow();
    expect(() => completeDemoAppointmentVisit(fixture(), { appointmentId: "other", completedAt: "2026-12-18" }, now)).toThrow();
    expect(appointmentCompletionSchema.safeParse({ appointmentId: "visit", completedAt: "invalid", mileage: -1 }).success).toBe(false);
  });
  it("rescheduling retains the same appointment, while no-show creates no history or revenue", () => {
    const state = fixture();
    const rescheduled = changeDemoAppointment(state, { kind: "RESCHEDULE", appointmentId: "visit", date: "2026-12-21", time: "09:00" }, now);
    expect(rescheduled.appointments[0].id).toBe("visit");
    expect(rescheduled.appointments[0].scheduledStart).toBe("2026-12-21T14:00:00.000Z");
    expect(completionReviewAppointments(rescheduled, now)).toHaveLength(0);
    const noShow = changeDemoAppointment(state, { kind: "NO_SHOW", appointmentId: "visit" }, now);
    expect(noShow.appointments[0].status).toBe("NO_SHOW");
    expect(noShow.serviceRecords).toHaveLength(0);
    expect(dashboardSummary(noShow, now).recoveredRevenueCents).toBe(0);
  });
});
