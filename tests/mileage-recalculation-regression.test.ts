import { describe, expect, it } from "vitest";
import { createInitialDemoState, type VehicleMileageReading } from "@/lib/demo-data";
import { calculateDrivingProfile, estimateServiceDueDate, isHistoricalMileageReading, validateMileageReading } from "@/lib/adaptive-mileage";
import { resolveVehicleForecastMileage } from "@/lib/demo-calculations";
import { resolveMaintenanceInterval } from "@/lib/service-intervals";
import { forecastReadiness } from "@/lib/forecast-readiness";
import { buildRevenueOpportunities } from "@/lib/revenue-recovery";

function fixture() {
  const state = createInitialDemoState();
  state.forecastAsOfDate = "2026-08-24";
  state.shop.defaultAnnualMileage = 12000;
  const vehicle = { ...state.vehicles[0], id: "qa-mileage-recalculation", currentMileage: 10000, estimatedAnnualMileage: 12000 };
  state.vehicles = [vehicle];
  state.drivingProfiles = [];
  state.outreachRecords = [];
  state.appointments = [];
  state.appointmentRequests = [];
  state.revenueOpportunities = [];
  state.declinedWorkRecords = [];
  state.serviceRecords = [];
  const service = { ...state.services[0], defaultMileageInterval: 3000, defaultTimeIntervalValue: 6, defaultTimeIntervalUnit: "MONTHS" as const };
  state.services = [service];
  state.maintenanceRecords = [{ ...state.maintenanceRecords[0], id: "qa-oil", vehicleId: vehicle.id, serviceId: service.id, lastCompletedDate: null, lastCompletedMileage: null, mileageIntervalOverride: null, timeIntervalValueOverride: null, recommendedMileageInterval: null, recommendedTimeIntervalMonths: null, isActive: true, appointmentId: undefined }];
  state.mileageReadings = [reading(state, 10000, "2026-06-24")];
  return state;
}
function reading(state: ReturnType<typeof createInitialDemoState>, mileage: number, date: string): VehicleMileageReading {
  return { id: `qa-${date}`, shopId: state.shop.id, vehicleId: state.vehicles[0].id, readingMileage: mileage, readingDate: date, source: "SHOP_MANUAL_ENTRY", verificationStatus: "VERIFIED", anomalyStatus: "NONE", includedInForecast: true };
}
function result(state: ReturnType<typeof fixture>) {
  const vehicle = state.vehicles[0];
  const forecast = resolveVehicleForecastMileage(state, vehicle);
  const effective = resolveMaintenanceInterval({ record: state.maintenanceRecords[0], service: state.services[0], vehicle, forecastMileage: forecast, asOf: state.forecastAsOfDate, shopTimezone: state.shop.timezone });
  return { forecast, effective, due: estimateServiceDueDate({ currentMileage: forecast.mileage!, dailyMileage: forecast.dailyMileage!, effective, asOf: state.forecastAsOfDate }) };
}

describe("QA June 24 / August 24 mileage lifecycle", () => {
  it("learns 29,918 miles/year but does not invent a completed oil service", () => {
    const state = fixture();
    expect(result(state).forecast.annualMileage).toBe(12000);
    expect(result(state).forecast.mileage).toBe(12005);
    state.mileageReadings.push(reading(state, 15000, "2026-08-24"));
    const after = result(state);
    expect(after.forecast).toMatchObject({ annualMileage: 29918, mileage: 15000, confidence: "MEDIUM", source: "SHOP_VERIFIED_READINGS" });
    expect(after.effective).toMatchObject({ mileageInterval: 3000, nextDueMileage: null, status: "NOT_ENOUGH_HISTORY" });
    expect(after.due.firstDueDate).toBeNull();
    expect(forecastReadiness(state)[0].missing).toHaveLength(1);
    expect(buildRevenueOpportunities(state)).toHaveLength(0);
    state.forecastAsOfDate = "2026-12-24";
    expect(result(state).forecast.mileage).toBe(25000);
    expect(state.serviceRecords).toHaveLength(0);
  });

  it("moves the predicted date, not the 18,000-mile threshold, once a real baseline exists", () => {
    const state = fixture();
    state.maintenanceRecords[0].lastCompletedMileage = 15000;
    state.maintenanceRecords[0].lastCompletedDate = "2026-08-24";
    state.mileageReadings = [reading(state, 15000, "2026-08-24")];
    const before = result(state);
    expect(before.due.mileageBasedDueDate).toBe("2026-11-24");
    state.mileageReadings.push(reading(state, 10000, "2026-06-24"));
    const after = result(state);
    expect(after.due.mileageBasedDueDate).toBe("2026-09-30");
    expect(after.effective.nextDueMileage).toBe(before.effective.nextDueMileage);
    expect(after.effective.nextDueMileage).toBe(18000);
    expect(after.effective.nextDueDate).toBe("2027-02-24");
    expect(forecastReadiness(state)).toHaveLength(0);
    state.forecastAsOfDate = "2026-10-01";
    const first = buildRevenueOpportunities(state);
    const second = buildRevenueOpportunities(state);
    expect(first).toHaveLength(1);
    expect(second.map((item) => item.id)).toEqual(first.map((item) => item.id));
    expect(new Set(second.map((item) => item.maintenanceRecordId)).size).toBe(1);
  });

  it("uses actual dates regardless of entry order and rejects same-date conflicts for review", () => {
    const state = fixture();
    const later = reading(state, 15000, "2026-08-24");
    expect(isHistoricalMileageReading("2026-06-24", [later], "2026-08-24")).toBe(true);
    const readings = [later, ...state.mileageReadings];
    expect(calculateDrivingProfile({ shopId: state.shop.id, vehicleId: state.vehicles[0].id, readings, asOf: "2026-08-24" }).calculatedAnnualMileage).toBe(29918);
    expect(validateMileageReading({ reading: { readingDate: "2026-08-24", readingMileage: 16000 }, existingReadings: [later], asOf: "2026-08-24" }).map((issue) => issue.code)).toContain("SAME_DAY_READING_CONFLICT");
    expect(validateMileageReading({ reading: { readingDate: "2026-08-24", readingMileage: 15000 }, existingReadings: [later], asOf: "2026-08-24" }).map((issue) => issue.code)).toContain("DUPLICATE_READING");
  });

  it("flags decreasing and implausible readings and isolates other vehicles and shops", () => {
    const state = fixture();
    for (const mileage of [9000, 90000]) expect(validateMileageReading({ reading: { readingDate: "2026-08-24", readingMileage: mileage }, existingReadings: state.mileageReadings, asOf: "2026-08-24" }).some((issue) => issue.severity === "warning")).toBe(true);
    state.mileageReadings.push({ ...reading(state, 15000, "2026-08-24"), shopId: "another-shop" }, { ...reading(state, 15000, "2026-08-24"), vehicleId: "another-vehicle" });
    expect(result(state).forecast.annualMileage).toBe(12000);
    state.maintenanceRecords[0].timeIntervalValueOverride = 6;
    state.maintenanceRecords[0].timeIntervalUnitOverride = "MONTHS";
    state.maintenanceRecords[0].lastCompletedDate = "2026-06-24";
    expect(result(state).effective.nextDueDate).toBe("2026-12-24");
  });
});
