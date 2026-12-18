import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { validateManualBlockCapacity } from "@/lib/appointment-request-workflow";

const start = new Date("2026-12-18T14:00:00Z");
const end = new Date("2026-12-18T15:00:00Z");
function client(occupied: boolean, blackout = false) {
  return {
    shop: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "shop", timezone: "America/New_York" }) },
    serviceDefinition: { findMany: vi.fn().mockResolvedValue([]) },
    smartMaintenanceBlock: { findMany: vi.fn().mockResolvedValue([{ id: "block", shopId: "shop", name: "Oil", timezone: "America/New_York", daysOfWeek: [5], startMinute: 540, endMinute: 600, maxVehicles: 1, maxLaborMinutes: 60, services: [], isActive: true, createdAt: start, updatedAt: start }]) },
    smartMaintenanceBlockBlackout: { findMany: vi.fn().mockResolvedValue(blackout ? [{ id: "blackout", shopId: "shop", blockId: null, startsAt: start, endsAt: end, createdAt: start, updatedAt: start }] : []) },
    appointment: { findMany: vi.fn().mockResolvedValue(occupied ? [{ shopId: "shop", scheduledStart: start, scheduledEnd: end, status: "CONFIRMED", totalLaborMinutes: 60 }] : []) },
    appointmentRequest: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as Prisma.TransactionClient;
}
describe("server manual block capacity", () => {
  it("rejects an occupied window", async () => {
    await expect(validateManualBlockCapacity(client(true), "shop", start, end, 60)).rejects.toMatchObject({ code: "APPOINTMENT_SLOT_UNAVAILABLE" });
  });
  it("allows remaining capacity", async () => {
    await expect(validateManualBlockCapacity(client(false), "shop", start, end, 60)).resolves.toBeUndefined();
  });
  it("rejects blackouts and excessive labor", async () => {
    await expect(validateManualBlockCapacity(client(false, true), "shop", start, end, 60)).rejects.toMatchObject({ code: "APPOINTMENT_SLOT_UNAVAILABLE" });
    await expect(validateManualBlockCapacity(client(false), "shop", start, end, 90)).rejects.toMatchObject({ code: "APPOINTMENT_SLOT_UNAVAILABLE" });
  });
  it("preserves manual booking outside controlled windows", async () => {
    await expect(validateManualBlockCapacity(client(true), "shop", new Date("2026-12-18T18:00:00Z"), new Date("2026-12-18T19:00:00Z"), 60)).resolves.toBeUndefined();
  });
});
