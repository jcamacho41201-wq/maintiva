import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedShopContext } from "@/lib/auth";
import type { VehicleMileageReading } from "@/lib/demo-data";

const db = vi.hoisted(() => ({ $transaction: vi.fn(), vehicle: { findFirst: vi.fn(), findUnique: vi.fn() }, vehicleMileageReading: { findMany: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
import { updatePilotVehicleMileage } from "@/lib/pilot-state";

const context: AuthenticatedShopContext = { userId: "qa-advisor", email: "qa@example.test", shopId: "qa-shop", shopName: "QA", shopTimezone: "America/New_York", role: "OWNER", isDemo: false };
type SavedReading = Omit<VehicleMileageReading, "readingDate"> & { readingDate: Date };
let rows: SavedReading[] = [];
let profile: Record<string, unknown> | null = null;
const vehicle = { id: "qa-mileage-vehicle", shopId: "qa-shop", customerId: "qa-customer", year: 2020, currentMileage: 0 };
const tx = {
  $queryRaw: vi.fn().mockResolvedValue([{ defaultAnnualMileage: 12000 }]),
  vehicleMileageReading: {
    findMany: vi.fn(async () => rows),
    create: vi.fn(async ({ data }: { data: Omit<SavedReading, "id"> }) => { const row = { ...data, id: `reading-${rows.length}` }; rows.push(row); return row; }),
  },
  vehicleDrivingProfile: {
    findUnique: vi.fn(async () => profile),
    upsert: vi.fn(async ({ create, update }: { create: Record<string, unknown>; update: Record<string, unknown> }) => { profile = profile ? { ...profile, ...update } : create; return profile; }),
  },
  vehicle: { update: vi.fn(async ({ data }: { data: { currentMileage: number } }) => { vehicle.currentMileage = data.currentMileage; return vehicle; }) },
  vehicleMaintenanceRecord: { updateMany: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
  auditLog: { create: vi.fn() },
};
beforeEach(() => {
  vi.clearAllMocks(); rows = []; profile = null; vehicle.currentMileage = 0;
  db.vehicle.findFirst.mockResolvedValue(vehicle);
  db.vehicle.findUnique.mockResolvedValue({ shopId: "other-shop" });
  db.vehicleMileageReading.findMany.mockImplementation(async () => rows);
  db.$transaction.mockImplementation(async (callback) => callback(tx));
});
const enter = (currentMileage: number, readingDate: string) => updatePilotVehicleMileage(context, { vehicleId: vehicle.id, currentMileage, readingDate });

describe("authenticated mileage entry transaction", () => {
  it("persists actual dated readings and recalculates the learned profile on the second entry", async () => {
    await enter(10000, "2026-06-24");
    expect(profile).toMatchObject({ calculatedAnnualMileage: 12000 });
    await enter(15000, "2026-08-24");
    expect(rows.map((row) => [row.readingMileage, row.readingDate.toISOString()])).toEqual([[10000, "2026-06-24T12:00:00.000Z"], [15000, "2026-08-24T12:00:00.000Z"]]);
    expect(profile).toMatchObject({ calculatedAnnualMileage: 29918, estimateSource: "SHOP_VERIFIED_READINGS" });
    expect(tx.vehicleMaintenanceRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ shopId: context.shopId, vehicleId: vehicle.id }) }));
    await enter(15000, "2026-08-24");
    expect(rows).toHaveLength(2);
  });
  it("accepts historical entries without overwriting the latest actual odometer", async () => {
    await enter(15000, "2026-08-24");
    await enter(10000, "2026-06-24");
    expect(vehicle.currentMileage).toBe(15000);
    expect(profile).toMatchObject({ calculatedAnnualMileage: 29918 });
    expect(rows[1]).toMatchObject({ source: "SHOP_MANUAL_ENTRY", includedInForecast: true });
  });
  it("quarantines same-day conflicts and implausible readings without advancing current mileage", async () => {
    await enter(10000, "2026-06-24");
    await enter(11000, "2026-06-24");
    await enter(90000, "2026-08-24");
    expect(rows.slice(1).every((row) => row.anomalyStatus === "NEEDS_REVIEW" && !row.includedInForecast)).toBe(true);
    expect(vehicle.currentMileage).toBe(10000);
    expect(profile).toMatchObject({ calculatedAnnualMileage: 12000 });
  });
  it("rejects another tenant before reading or changing mileage", async () => {
    db.vehicle.findFirst.mockResolvedValue(null);
    await expect(enter(10000, "2026-06-24")).rejects.toMatchObject({ code: "VEHICLE_NOT_IN_ACTIVE_SHOP" });
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.vehicleMileageReading.findMany).not.toHaveBeenCalled();
  });
});
