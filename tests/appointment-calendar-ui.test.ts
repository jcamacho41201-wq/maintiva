import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";

const appointmentsPage = readFileSync("src/app/appointments/page.tsx", "utf8");
const dashboardPage = readFileSync("src/app/page.tsx", "utf8");

describe("appointment calendar release UI", () => {
  it("renders the calendar as a time grid with explicit request and region labels", () => {
    expect(appointmentsPage).toContain("layoutTimedEvents");
    expect(appointmentsPage).toContain("gridTemplateColumns");
    expect(appointmentsPage).toContain("overlapCount");
    expect(appointmentsPage).toContain("PENDING REQUEST");
    expect(appointmentsPage).toContain("CONFIRMED");
    expect(appointmentsPage).toContain("Maintenance capacity");
    expect(appointmentsPage).toContain("UNAVAILABLE");
    expect(appointmentsPage).toContain("Times shown in shop local time");
  });

  it("keeps appointment requests visible from the main dashboard", () => {
    const attention = readFileSync("src/components/shop-attention.tsx", "utf8");
    expect(dashboardPage).toContain("<ShopAttention />");
    expect(attention).toContain("pending.map");
    expect(attention).toContain("Approve appointment");
    expect(attention).toContain("store.acceptAppointmentRequest(id)");
    expect(attention).toContain("store.declineMaintenanceRequest(id");
  });
});
