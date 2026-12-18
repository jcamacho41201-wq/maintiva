import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedShopContext } from "@/lib/auth";

const db = vi.hoisted(() => ({ transaction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: db.transaction } }));
import { completePilotAppointment } from "@/lib/pilot-state";

const context = { shopId: "shop", userId: "owner", shopTimezone: "America/New_York", role: "OWNER" } as AuthenticatedShopContext;
function fixture() {
  const appointment = { id: "appointment", shopId: "shop", customerId: "customer", vehicleId: "vehicle", status: "CONFIRMED", scheduledStart: new Date("2026-12-18T14:00:00Z"), scheduledEnd: new Date("2026-12-18T15:00:00Z"), completedAt: null as Date | null, completedRevenueCents: null as number | null, totalLaborMinutes: 60, notes: null, opportunityId: "opportunity", services: [{ id: "line", serviceDefinitionId: "oil", maintenanceRecordId: "maintenance", serviceName: "Oil", priceCents: 50000, laborMinutes: 60 }] };
  const history: Array<Record<string, unknown>> = [];
  const readings: Array<Record<string, unknown>> = [];
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $queryRaw: vi.fn().mockResolvedValue([{ defaultAnnualMileage: 12500 }]),
    appointment: {
      findFirst: vi.fn(async ({ where }: { where: { shopId: string } }) => where.shopId === appointment.shopId ? appointment : null),
      update: vi.fn(async ({ data }: { data: object }) => Object.assign(appointment, data)),
    },
    vehicle: { findFirstOrThrow: vi.fn().mockResolvedValue({ id: "vehicle", customerId: "customer", year: 2020, lastServiceDate: null }), update: vi.fn().mockResolvedValue({}) },
    customer: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    serviceHistoryRecord: {
      findMany: vi.fn(async () => history),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { if (history.some((item) => item.id === data.id)) throw new Error("duplicate history"); history.push(data); return data; }),
      updateMany: vi.fn(async ({ data }: { data: object }) => { history.forEach((item) => Object.assign(item, data)); return { count: history.length }; }),
    },
    vehicleMileageReading: { findMany: vi.fn(async () => readings), create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => { readings.push(data); return data; }) },
    vehicleMaintenanceRecord: { findFirst: vi.fn().mockResolvedValue({ id: "maintenance", lastCompletedDate: new Date("2026-06-18") }), update: vi.fn().mockResolvedValue({}), findMany: vi.fn().mockResolvedValue([]) },
    vehicleDrivingProfile: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn().mockResolvedValue({}) },
    declinedWorkRecord: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    maintenanceRevenueOpportunity: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  db.transaction.mockImplementation(async (callback) => callback(tx));
  return { tx, appointment, history, readings };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-18T20:00:00Z")); });
afterEach(() => vi.useRealTimers());
describe("transactional appointment completion", () => {
  it("writes completion, history, reading and profile once and preserves recorded totals on retry", async () => {
    const { tx, appointment, history, readings } = fixture();
    const input = { appointmentId: "appointment", completedAt: "2026-12-18", mileage: 63000, completedRevenueCents: 10000 };
    await completePilotAppointment(context, input);
    await completePilotAppointment(context, { ...input, mileage: 64000, completedRevenueCents: 50000 });
    expect(appointment).toMatchObject({ status: "COMPLETED", completedRevenueCents: 10000 });
    expect(history).toHaveLength(1);
    expect(readings).toHaveLength(1);
    expect(tx.vehicleDrivingProfile.upsert).toHaveBeenCalledTimes(1);
    expect(tx.vehicleMaintenanceRecord.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ lastCompletedMileage: 63000, outreachStatus: "NEEDS_OUTREACH", appointmentId: null }) }));
    expect(tx.$executeRaw).toHaveBeenCalled();
  });
  it("persists null mileage/revenue, then fills only that visit's mileage without duplicating history", async () => {
    const { appointment, history, readings } = fixture();
    await completePilotAppointment(context, { appointmentId: "appointment", completedAt: "2026-12-18" });
    expect(appointment.completedRevenueCents).toBeNull();
    expect(history[0].mileage).toBeNull();
    expect(readings).toHaveLength(0);
    await completePilotAppointment(context, { appointmentId: "appointment", completedAt: "2026-12-18", mileage: 63000, completedRevenueCents: 50000 });
    expect(history).toHaveLength(1);
    expect(history[0].mileage).toBe(63000);
    expect(appointment.completedRevenueCents).toBeNull();
  });
  it("denies other-shop, cancelled and future visits before writing", async () => {
    const { appointment, tx } = fixture();
    const input = { appointmentId: "appointment", completedAt: "2026-12-18" };
    await expect(completePilotAppointment({ ...context, shopId: "other" }, input)).rejects.toMatchObject({ code: "APPOINTMENT_NOT_FOUND" });
    appointment.status = "CANCELLED";
    await expect(completePilotAppointment(context, input)).rejects.toMatchObject({ code: "APPOINTMENT_NOT_READY" });
    appointment.status = "CONFIRMED";
    appointment.scheduledEnd = new Date("2026-12-19T15:00:00Z");
    await expect(completePilotAppointment(context, input)).rejects.toMatchObject({ code: "APPOINTMENT_NOT_READY" });
    expect(tx.serviceHistoryRecord.create).not.toHaveBeenCalled();
  });
  it("rejects conflicting mileage before any completion write", async () => {
    const { readings, tx } = fixture();
    readings.push({ readingDate: new Date("2026-12-01"), readingMileage: 70000, source: "SHOP_MANUAL_ENTRY", verificationStatus: "VERIFIED", anomalyStatus: "NONE", includedInForecast: true });
    await expect(completePilotAppointment(context, { appointmentId: "appointment", completedAt: "2026-12-18", mileage: 60000 })).rejects.toMatchObject({ code: "VISIT_MILEAGE_REVIEW_REQUIRED" });
    expect(tx.appointment.update).not.toHaveBeenCalled();
    expect(tx.serviceHistoryRecord.create).not.toHaveBeenCalled();
  });
});
