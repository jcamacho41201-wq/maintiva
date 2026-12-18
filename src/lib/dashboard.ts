import type { DemoState } from "@/lib/demo-data";
import { retentionReport } from "@/lib/retention";
import { addCalendarDays, normalizeDateOnly } from "@/lib/forecast-dates";
import { calculateSmartMaintenanceBlockAvailability } from "@/lib/smart-maintenance-blocks";

export function dashboardSummary(state: DemoState, now = new Date()) {
  const today = normalizeDateOnly(now.toISOString(), state.shop.timezone);
  const report = retentionReport({ ...state, forecastAsOfDate: today }, "MONTH");
  const attributed = state.appointments.filter((item) => item.shopId === state.shop.id && item.attributionSource === "MAINTIVA_OUTREACH");
  const generated = attributed.filter((item) => {
    if (!item.createdAt || !Number.isFinite(Date.parse(item.createdAt))) return false;
    const date = normalizeDateOnly(item.createdAt, state.shop.timezone);
    return date >= report.from && date <= today && !["CANCELLED", "NO_SHOW"].includes(item.status);
  });
  return {
    ...report,
    appointmentsGenerated: generated.length,
    upcoming: attributed.filter((item) => ["REQUESTED", "CONFIRMED", "IN_PROGRESS"].includes(item.status) && Date.parse(item.scheduledEnd) > now.getTime()).sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart)),
    pending: state.appointmentRequests.filter((item) => item.shopId === state.shop.id && item.status === "PENDING" && Date.parse(item.expiresAt) > now.getTime()),
  };
}

export function dashboardAvailability(state: DemoState, now = new Date()) {
  const from = normalizeDateOnly(now.toISOString(), state.shop.timezone);
  const days = Array.from({ length: 7 }, (_, index) => addCalendarDays(from, index));
  const commitments = state.appointmentRequests.filter((request) => request.shopId === state.shop.id && request.status === "PENDING" && Date.parse(request.expiresAt) > now.getTime()).map((request) => ({ id: request.id, shopId: request.shopId, blockId: request.smartMaintenanceBlockId, startsAt: request.requestedStart, endsAt: request.requestedEnd, status: "PENDING" as const, vehicleCount: 1, laborMinutes: request.totalLaborMinutes }));
  const rows = state.smartMaintenanceBlocks.filter((block) => block.shopId === state.shop.id && block.isActive && !block.archivedAt).flatMap((block) =>
    state.services.filter((service) => service.shopId === state.shop.id && service.isActive && block.serviceDefinitionIds.includes(service.id)).map((service) => {
      const input = { shop: state.shop, blocks: [block], services: [service], selectedServiceIds: [service.id], appointments: state.appointments, blackouts: state.smartMaintenanceBlockBlackouts, commitments, dateFrom: from, dateTo: days[6], now };
      const open = calculateSmartMaintenanceBlockAvailability(input);
      const possible = calculateSmartMaintenanceBlockAvailability({ ...input, appointments: [], commitments: [] });
      return { id: `${block.id}:${service.id}`, name: service.name, blockName: block.name, days: days.map((day) => {
        const onDay = (date: string) => normalizeDateOnly(date, state.shop.timezone) === day;
        const slot = open.find((item) => onDay(item.startsAt));
        return { day, slot, status: slot ? "OPEN" as const : possible.some((item) => onDay(item.startsAt)) ? "FULL" as const : "UNAVAILABLE" as const };
      }) };
    }),
  );
  return { days, rows };
}
