"use client";
import { useRef, useState } from "react";
import type { Appointment } from "@/lib/demo-data";
import { useDemoStore } from "@/lib/demo-store";

export function AppointmentFollowupActions({ appointment }: { appointment: Appointment }) {
  const store = useDemoStore();
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const busy = useRef(false);
  async function save(kind: "NO_SHOW" | "RESCHEDULE") {
    if (busy.current) return;
    busy.current = true; setSaving(true); setError("");
    try {
      const result = await store.changeAppointment(kind === "NO_SHOW" ? { appointmentId: appointment.id, kind } : { appointmentId: appointment.id, kind, date, time });
      if (!result.ok) setError(result.message ?? "Unable to save."); else setEditing(false);
    } catch { setError("Unable to save. Please retry."); }
    finally { busy.current = false; setSaving(false); }
  }
  if (!["CONFIRMED", "IN_PROGRESS"].includes(appointment.status)) return null;
  return <div className="mt-3 text-sm"><div className="flex flex-wrap gap-4"><button disabled={saving} onClick={() => setEditing(!editing)} className="font-semibold text-violet-900">Reschedule</button>{Date.parse(appointment.scheduledEnd) <= openedAt && <button disabled={saving} onClick={() => void save("NO_SHOW")} className="font-semibold text-zinc-600">Mark no-show</button>}</div>
    {editing && <form onSubmit={(event) => { event.preventDefault(); void save("RESCHEDULE"); }} className="mt-3 flex flex-wrap items-end gap-3"><label>New date<input required type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 block rounded-lg border border-zinc-300 p-2" /></label><label>Time ({store.state.shop.timezone})<input required type="time" value={time} onChange={(event) => setTime(event.target.value)} className="mt-1 block rounded-lg border border-zinc-300 p-2" /></label><button disabled={saving} className="rounded-lg bg-violet-950 px-3 py-2 font-semibold text-white">{saving ? "Saving..." : "Save time"}</button><p className="w-full text-xs text-zinc-500">Confirm the new time with the customer. No message will be sent.</p></form>}
    {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
  </div>;
}
