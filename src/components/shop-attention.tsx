"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useDemoStore } from "@/lib/demo-store";
import { dashboardSummary } from "@/lib/dashboard";
import { appointmentNeedsMileage, completionReviewAppointments } from "@/lib/appointment-completion";
import { AppointmentCompletionDialog } from "@/components/appointment-completion-dialog";
import { AppointmentFollowupActions } from "@/components/appointment-followup-actions";
import type { Appointment } from "@/lib/demo-data";
import { formatCurrency } from "@/lib/utils";
import { groupMessageActivity, needsMessageAttention } from "@/lib/message-activity";

export function ShopAttention() {
  const store = useDemoStore();
  const { state } = store;
  const pending = dashboardSummary(state).pending;
  const visits = completionReviewAppointments(state);
  const [completion, setCompletion] = useState<Appointment | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const replies = groupMessageActivity(state.outreachRecords, state.shop.id).filter((group) => group.attempts.some(needsMessageAttention));
  const identity = (customerId: string, vehicleId: string) => {
    const customer = state.customers.find((item) => item.id === customerId && item.shopId === state.shop.id);
    const vehicle = state.vehicles.find((item) => item.id === vehicleId && item.shopId === state.shop.id);
    return `${customer ? `${customer.firstName} ${customer.lastName}` : "Customer"} · ${vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model}` : "Vehicle"}`;
  };
  const displayTime = (date: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: state.shop.timezone }).format(new Date(date));
  async function decide(id: string, approve: boolean) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(id); setError("");
    try {
      const request = pending.find((item) => item.id === id)!;
      const result = approve ? await store.acceptAppointmentRequest(id) : await store.declineMaintenanceRequest(id, "Declined by shop");
      if (!result.ok) setError(result.message ?? "Could not save the decision.");
      else if (approve) setConfirmation(`Your ${request.services.map((item) => item.serviceNameSnapshot).join(", ")} appointment at ${state.shop.name} is confirmed for ${displayTime(request.requestedStart)}. Please contact the shop if your plans change.`);
    } catch { setError("Could not save the decision. Please retry."); }
    finally { busyRef.current = false; setBusy(null); }
  }
  return <section aria-labelledby="attention-heading"><div className="mb-4 flex items-center justify-between gap-3"><h2 id="attention-heading" className="text-xl font-semibold">Needs your attention</h2><span className="text-sm text-zinc-500">{pending.length + visits.length + replies.length} items</span></div>
    {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
    <div className="grid gap-3 lg:grid-cols-2">
      {pending.map((request) => <article key={request.id} className="rounded-lg border border-zinc-200 bg-white p-5"><h3 className="font-semibold">{identity(request.customerId, request.vehicleId)}</h3><p className="mt-2 text-sm">{request.services.map((item) => item.serviceNameSnapshot).join(", ")}</p><p className="mt-1 text-sm text-zinc-600">{displayTime(request.requestedStart)} · {formatCurrency(request.estimatedRevenueCents)} estimated</p><div className="mt-4 flex flex-wrap gap-3"><button disabled={!!busy} onClick={() => void decide(request.id, true)} className="rounded-lg bg-violet-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === request.id ? "Saving..." : "Approve appointment"}</button><button disabled={!!busy} onClick={() => void decide(request.id, false)} className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold disabled:opacity-50">Decline</button></div></article>)}
      {visits.map((appointment) => <article key={appointment.id} className="rounded-lg border border-zinc-200 bg-white p-5"><h3 className="font-semibold">{identity(appointment.customerId, appointment.vehicleId)}</h3><p className="mt-2 text-sm">{appointment.serviceNames.join(", ")} · {appointmentNeedsMileage(state, appointment) ? "Mileage Needed" : "Appointment completed?"}</p><p className="mt-1 text-xs text-zinc-500">{displayTime(appointment.scheduledStart)}</p><div className="mt-4 flex flex-wrap gap-3"><button onClick={() => setCompletion(appointment)} className="rounded-lg bg-violet-950 px-4 py-2 text-sm font-semibold text-white">{appointmentNeedsMileage(state, appointment) ? "Enter mileage" : "Complete & update mileage"}</button><Link href="/appointments" className="px-2 py-2 text-sm font-semibold text-violet-900">Appointment details</Link></div><AppointmentFollowupActions appointment={appointment} /></article>)}
      {replies.map(({ id, latest }) => <Link key={id} href="/retention?tab=review" className="rounded-lg border border-zinc-200 bg-white p-5"><p className="font-semibold">{identity(latest.customerId, latest.vehicleId)}</p><p className="mt-2 text-sm">{latest.smsDeliveryStatus === "FAILED" ? "Message not delivered" : "Customer response needs attention"}</p><p className="mt-2 text-sm text-violet-900">Review communication</p></Link>)}
    </div>
    {!pending.length && !visits.length && !replies.length && <p className="border-y border-zinc-200 py-6 text-sm text-zinc-500">No appointments or customer responses need attention.</p>}
    {confirmation && <div className="mt-4 border-t border-zinc-200 pt-4"><label className="text-sm font-semibold">Customer confirmation draft · Not sent<textarea value={confirmation} onChange={(event) => setConfirmation(event.target.value)} rows={3} className="mt-2 w-full rounded-lg border border-zinc-300 p-3 text-sm font-normal" /></label><p className="mt-2 text-xs text-zinc-500">SMS remains disabled. Review and contact the customer through your existing communication process.</p><button onClick={() => setConfirmation("")} className="mt-2 text-sm font-semibold text-violet-900">Dismiss draft</button></div>}
    {completion && <AppointmentCompletionDialog appointment={completion} onClose={() => setCompletion(null)} />}
  </section>;
}
