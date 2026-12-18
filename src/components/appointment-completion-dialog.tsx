"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Appointment } from "@/lib/demo-data";
import { useDemoStore } from "@/lib/demo-store";
import { appointmentNeedsMileage } from "@/lib/appointment-completion";
import { currentDateInTimeZone } from "@/lib/utils";

export function AppointmentCompletionDialog({ appointment, onClose }: { appointment: Appointment; onClose: () => void }) {
  const store = useDemoStore();
  const missing = appointmentNeedsMileage(store.state, appointment);
  const [mileage, setMileage] = useState("");
  const [revenue, setRevenue] = useState("");
  const [date, setDate] = useState(missing ? appointment.completedAt!.slice(0, 10) : currentDateInTimeZone(store.state.shop.timezone));
  const [skipMileage, setSkipMileage] = useState(false);
  const [confirmed, setConfirmed] = useState(missing);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const latest = store.state.mileageReadings.filter((item) => item.shopId === appointment.shopId && item.vehicleId === appointment.vehicleId && item.includedInForecast && item.verificationStatus !== "EXCLUDED").sort((a, b) => b.readingDate.localeCompare(a.readingDate))[0];
  async function save() {
    if (busy.current) return;
    if (!confirmed || (!skipMileage && !mileage.trim())) { setError("Confirm the performed services and enter mileage, or choose Mileage not available."); return; }
    busy.current = true; setSaving(true); setError("");
    try {
      const result = await store.completeAppointment({ appointmentId: appointment.id, completedAt: date, mileage: skipMileage ? undefined : Number(mileage), completedRevenueCents: missing || !revenue.trim() ? undefined : Math.round(Number(revenue) * 100) });
      if (result.ok) onClose(); else setError(result.message ?? "Could not save this visit.");
    } catch { setError("Could not save this visit. Please retry."); }
    finally { busy.current = false; setSaving(false); }
  }
  return <dialog ref={dialog} onCancel={(event) => { event.preventDefault(); if (!busy.current) onClose(); }} aria-labelledby="completion-title" className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-lg border border-zinc-200 bg-white p-5 backdrop:bg-zinc-950/40">
    <div className="flex items-center justify-between gap-3"><h2 id="completion-title" className="text-xl font-semibold">{missing ? "Enter visit mileage" : "Complete & update mileage"}</h2><button disabled={saving} onClick={onClose} aria-label="Close" title="Close" className="p-2"><X className="h-5 w-5" /></button></div>
    <p className="mt-3 text-sm text-zinc-600">{appointment.serviceNames.join(", ")}</p>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="mt-5 space-y-4">
      {!missing && <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1" />These services were performed.</label>}
      <label className="block text-sm font-medium">Visit date<input required disabled={missing || saving} type="date" value={date} max={currentDateInTimeZone(store.state.shop.timezone)} onChange={(event) => setDate(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 p-2" /></label>
      <label className="block text-sm font-medium">Odometer at this visit<input autoFocus type="number" min="0" max="3000000" step="1" disabled={skipMileage || saving} value={mileage} onChange={(event) => setMileage(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 p-2" /></label>
      <p className="text-xs text-zinc-500">{latest ? `Last recorded: ${latest.readingMileage.toLocaleString()} miles on ${latest.readingDate.slice(0, 10)}` : "No previous recorded mileage."}</p>
      {!missing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={skipMileage} onChange={(event) => setSkipMileage(event.target.checked)} />Mileage not available. Keep a Mileage Needed reminder.</label>}
      {!missing && <label className="block text-sm font-medium">Actual invoice amount (optional)<input type="number" min="0" step="0.01" value={revenue} disabled={saving} onChange={(event) => setRevenue(event.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 p-2" /><span className="mt-1 block text-xs font-normal text-zinc-500">Leave blank if unknown. Estimated booking value is not recorded revenue.</span></label>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={saving} className="w-full rounded-lg bg-violet-950 px-4 py-3 font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : missing ? "Save mileage" : "Complete visit"}</button>
    </form>
  </dialog>;
}
