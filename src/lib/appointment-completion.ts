import { z } from "zod";
import type { Appointment, DemoState } from "@/lib/demo-data";
import { calculateDrivingProfile, validateMileageReading } from "@/lib/adaptive-mileage";
import { currentDateInTimeZone } from "@/lib/utils";
import { capacityUsedBySlot, zonedTimeToUtc } from "@/lib/smart-maintenance-blocks";
import { appointmentRequestCommitments } from "@/lib/appointment-requests";

export const appointmentCompletionSchema = z.object({
  appointmentId: z.string().min(1),
  completedAt: z.iso.date(),
  mileage: z.number().int().min(0).max(3000000).optional(),
  completedRevenueCents: z.number().int().min(0).max(100000000).optional(),
  completedLaborHours: z.number().positive().max(1000).optional(),
  notes: z.string().max(2000).optional(),
});
export type AppointmentCompletionInput = z.infer<typeof appointmentCompletionSchema>;
export const appointmentChangeSchema = z.discriminatedUnion("kind", [
  z.object({ appointmentId: z.string().min(1), kind: z.literal("NO_SHOW") }),
  z.object({ appointmentId: z.string().min(1), kind: z.literal("RESCHEDULE"), date: z.iso.date(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
]);
export type AppointmentChangeInput = z.infer<typeof appointmentChangeSchema>;

export function changeDemoAppointment(state: DemoState, input: AppointmentChangeInput, now = new Date()): DemoState {
  const parsed = appointmentChangeSchema.parse(input);
  const appointment = state.appointments.find((item) => item.id === parsed.appointmentId && item.shopId === state.shop.id);
  if (!appointment) throw new Error("Appointment not found.");
  if (parsed.kind === "NO_SHOW" && appointment.status === "NO_SHOW") return state;
  if (!["CONFIRMED", "IN_PROGRESS"].includes(appointment.status)) throw new Error("This appointment can no longer be changed.");
  if (parsed.kind === "NO_SHOW") {
    if (Date.parse(appointment.scheduledEnd) > now.getTime()) throw new Error("Wait until the scheduled visit has passed.");
    return { ...state, appointments: state.appointments.map((item) => item.id === appointment.id ? { ...item, status: "NO_SHOW" } : item) };
  }
  const [hour, minute] = parsed.time.split(":").map(Number);
  const start = zonedTimeToUtc(parsed.date, hour * 60 + minute, state.shop.timezone);
  const end = new Date(start.getTime() + Math.max(0.5, appointment.totalLaborHours) * 3600000);
  if (start <= now) throw new Error("Choose a future time.");
  const others = state.appointments.filter((item) => item.id !== appointment.id && item.shopId === state.shop.id);
  if (others.some((item) => item.vehicleId === appointment.vehicleId && ["REQUESTED", "CONFIRMED", "IN_PROGRESS"].includes(item.status) && Date.parse(item.scheduledStart) < end.getTime() && Date.parse(item.scheduledEnd) > start.getTime())) throw new Error("This vehicle already has an overlapping appointment.");
  if (state.smartMaintenanceBlockBlackouts.some((item) => item.shopId === state.shop.id && !item.blockId && Date.parse(item.startsAt) < end.getTime() && Date.parse(item.endsAt) > start.getTime())) throw new Error("The shop is unavailable.");
  for (const block of state.smartMaintenanceBlocks.filter((item) => item.shopId === state.shop.id && item.isActive && !item.archivedAt)) {
    const day = currentDateInTimeZone(block.timezone, start);
    if (!block.daysOfWeek.includes(new Date(`${day}T12:00:00Z`).getUTCDay()) || start >= zonedTimeToUtc(day, block.endMinute, block.timezone) || end <= zonedTimeToUtc(day, block.startMinute, block.timezone)) continue;
    const usage = capacityUsedBySlot({ shopId: state.shop.id, blockId: block.id, slotStart: start, slotEnd: end, appointments: others, commitments: appointmentRequestCommitments(state.appointmentRequests, now) });
    if (usage.vehicleCount + 1 > block.maxVehicles || usage.laborMinutes + appointment.totalLaborHours * 60 > block.maxLaborMinutes || state.smartMaintenanceBlockBlackouts.some((item) => item.shopId === state.shop.id && item.blockId === block.id && Date.parse(item.startsAt) < end.getTime() && Date.parse(item.endsAt) > start.getTime())) throw new Error("This window is closed or at capacity.");
  }
  return { ...state, appointments: state.appointments.map((item) => item.id === appointment.id ? { ...item, status: "CONFIRMED", scheduledStart: start.toISOString(), scheduledEnd: end.toISOString() } : item) };
}

export function appointmentHistoryPrefix(appointmentId: string) {
  return `appointment-visit:${appointmentId}:`;
}

export function appointmentNeedsMileage(state: DemoState, appointment: Appointment) {
  return appointment.status === "COMPLETED" && state.serviceRecords.some((record) =>
    record.shopId === appointment.shopId && record.vehicleId === appointment.vehicleId &&
    record.id.startsWith(appointmentHistoryPrefix(appointment.id)) && record.mileage == null,
  );
}

export function completionReviewAppointments(state: DemoState, now = new Date()) {
  return state.appointments.filter((appointment) => appointment.shopId === state.shop.id &&
    appointment.attributionSource === "MAINTIVA_OUTREACH" &&
    ((["CONFIRMED", "IN_PROGRESS"].includes(appointment.status) && Date.parse(appointment.scheduledEnd) <= now.getTime()) || appointmentNeedsMileage(state, appointment)),
  ).sort((a, b) => a.scheduledEnd.localeCompare(b.scheduledEnd));
}

export function completeDemoAppointmentVisit(state: DemoState, input: AppointmentCompletionInput, now = new Date()): DemoState {
  const parsed = appointmentCompletionSchema.parse(input);
  const appointment = state.appointments.find((item) => item.id === input.appointmentId && item.shopId === state.shop.id);
  if (!appointment) throw new Error("Appointment not found.");
  if (!["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(appointment.status) || Date.parse(appointment.scheduledEnd) > now.getTime()) throw new Error("This appointment is not ready for completion.");
  const alreadyCompleted = appointment.status === "COMPLETED";
  if (alreadyCompleted && (!appointmentNeedsMileage(state, appointment) || parsed.mileage === undefined)) return state;
  const date = alreadyCompleted ? appointment.completedAt!.slice(0, 10) : parsed.completedAt;
  if (date > currentDateInTimeZone(state.shop.timezone, now) || date < currentDateInTimeZone(state.shop.timezone, new Date(appointment.scheduledStart))) throw new Error("Choose a valid completion date.");
  const vehicle = state.vehicles.find((item) => item.id === appointment.vehicleId && item.shopId === state.shop.id)!;
  const readings = state.mileageReadings.filter((item) => item.vehicleId === vehicle.id && item.shopId === state.shop.id);
  if (parsed.mileage !== undefined) {
    const issues = validateMileageReading({ reading: { readingMileage: parsed.mileage, readingDate: date }, existingReadings: readings, vehicleYear: vehicle.year, asOf: currentDateInTimeZone(state.shop.timezone, now) });
    if (issues.some((item) => item.code !== "DUPLICATE_READING") || readings.some((item) => item.readingDate.slice(0, 10) === date && item.readingMileage !== parsed.mileage)) throw new Error("This mileage conflicts with history. Review the vehicle, or complete without mileage.");
  }
  const draft = structuredClone(state);
  const prefix = appointmentHistoryPrefix(appointment.id);
  if (!alreadyCompleted) appointment.serviceNames.forEach((name, index) => draft.serviceRecords.push({ id: `${prefix}${index}`, shopId: state.shop.id, customerId: appointment.customerId, vehicleId: vehicle.id, serviceName: name, completedAt: date, mileage: parsed.mileage ?? null, priceCents: 0, notes: "Actual invoice total recorded on appointment; no per-service allocation." }));
  else draft.serviceRecords = draft.serviceRecords.map((item) => item.id.startsWith(prefix) ? { ...item, mileage: parsed.mileage! } : item);
  if (parsed.mileage !== undefined && !readings.some((item) => item.readingDate.slice(0, 10) === date && item.readingMileage === parsed.mileage)) draft.mileageReadings.push({ id: `${prefix}mileage`, shopId: state.shop.id, vehicleId: vehicle.id, readingDate: date, readingMileage: parsed.mileage, source: "SHOP_MANUAL_ENTRY", verificationStatus: "VERIFIED", anomalyStatus: "NONE", includedInForecast: true });
  draft.maintenanceRecords = draft.maintenanceRecords.map((record) => record.shopId === state.shop.id && record.vehicleId === vehicle.id && (appointment.maintenanceRecordIds.includes(record.id) || appointment.serviceNames.includes(record.serviceName)) && (!record.lastCompletedDate || record.lastCompletedDate.slice(0, 10) <= date) ? { ...record, lastCompletedDate: date, lastCompletedMileage: parsed.mileage ?? null, outreachStatus: "NEEDS_OUTREACH", appointmentId: undefined } : record);
  draft.appointments = draft.appointments.map((item) => item.id === appointment.id && !alreadyCompleted ? { ...item, status: "COMPLETED", completedAt: date, completedRevenueCents: parsed.completedRevenueCents, completedLaborHours: parsed.completedLaborHours ?? item.totalLaborHours } : item);
  draft.revenueOpportunities = draft.revenueOpportunities.map((item) => item.shopId === state.shop.id && item.stage === "BOOKED" && (item.id === appointment.opportunityId || appointment.maintenanceRecordIds.includes(item.maintenanceRecordId ?? "")) ? { ...item, stage: "COMPLETED" } : item);
  draft.vehicles = draft.vehicles.map((item) => item.id === vehicle.id ? { ...item, lastServiceDate: !item.lastServiceDate || item.lastServiceDate <= date ? date : item.lastServiceDate } : item);
  const profile = calculateDrivingProfile({ shopId: state.shop.id, vehicleId: vehicle.id, readings: draft.mileageReadings.filter((item) => item.vehicleId === vehicle.id && item.shopId === state.shop.id), shopDefaultAnnualMileage: state.shop.defaultAnnualMileage, existingProfile: state.drivingProfiles.find((item) => item.vehicleId === vehicle.id), asOf: now, shopTimezone: state.shop.timezone });
  draft.drivingProfiles = [...draft.drivingProfiles.filter((item) => item.vehicleId !== vehicle.id), { ...profile, id: state.drivingProfiles.find((item) => item.vehicleId === vehicle.id)?.id ?? `profile-${vehicle.id}` }];
  return draft;
}
