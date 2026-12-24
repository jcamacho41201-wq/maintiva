"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, PauseCircle, TrendingUp } from "lucide-react";
import { useDemoStore } from "@/lib/demo-store";
import { dashboardAvailability, dashboardSummary } from "@/lib/dashboard";
import { ShopAttention } from "@/components/shop-attention";
import { formatCurrency } from "@/lib/utils";
import type { ReportRange } from "@/lib/retention";

export default function DashboardPage() {
  const { state, ready, loadError } = useDemoStore();
  const [range, setRange] = useState<ReportRange>("MONTH");
  if (!ready) return <p role="status" className="py-12 text-zinc-600">Loading shop…</p>;
  if (loadError) return <div role="alert" className="py-12 text-red-800"><h1 className="font-semibold">We could not load your shop.</h1><p>Refresh the page or sign in again.</p></div>;
  const report = dashboardSummary(state, new Date(), range);
  const availability = dashboardAvailability(state);
  const date = (value: string) => new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: state.shop.timezone }).format(new Date(value));
  const customerName = (id: string) => { const customer = state.customers.find((item) => item.id === id && item.shopId === state.shop.id); return customer ? `${customer.firstName} ${customer.lastName}` : "Customer unavailable"; };
  const vehicleName = (id: string) => {
    const vehicle = state.vehicles.find((item) => item.id === id && item.shopId === state.shop.id);
    return vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model}` : "Vehicle unavailable";
  };
  return <div className="mx-auto max-w-6xl space-y-8">
    <header><p className="text-sm text-zinc-500">{state.shop.name}</p><h1 className="mt-1 text-3xl font-semibold">Dashboard</h1><p className="mt-2 text-sm text-zinc-600">{new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: state.shop.timezone }).format(new Date())}</p></header>
    {state.shop.isDemo && <p role="status" className="border-l-4 border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-900">Demo workspace · Example bookings and revenue, not real business results.</p>}
    <label className="block text-sm text-zinc-600">Results period<select aria-label="Results period" value={range} onChange={(event) => setRange(event.target.value as ReportRange)} className="ml-3 rounded-md border border-zinc-300 bg-white px-3 py-2"><option value="MONTH">This month</option><option value="30_DAYS">Last 30 days</option><option value="QUARTER">Quarter to date</option><option value="ALL">All time</option></select></label>
    <section aria-label="Monthly Maintiva results" className="flex flex-wrap items-center gap-6 border-y border-violet-200 bg-violet-50 px-5 py-7 sm:px-8">
      <TrendingUp className="hidden h-12 w-12 shrink-0 text-violet-700 sm:block" />
      <div className="min-w-0 flex-1"><h2 className="text-base font-semibold text-violet-950">Business Brought Back</h2><p className="mt-2 break-all text-4xl font-bold text-violet-950 sm:text-5xl">{formatCurrency(report.recoveredRevenueCents)}</p><p className="mt-2 text-xs text-zinc-600">Recorded completed Maintiva jobs · {report.from === "0000-01-01" ? "All time" : report.from} through {report.through}</p></div>
      <div className="grid w-full gap-4 border-t border-violet-200 pt-5 text-sm sm:w-auto sm:border-l sm:border-t-0 sm:pl-7 sm:pt-0"><p className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 text-emerald-700" /><strong>{report.completedCount}</strong> completed jobs</p><p className="flex items-center gap-3"><CalendarDays className="h-5 w-5 text-violet-800" /><strong>{report.appointmentsGenerated}</strong> appointments generated</p></div>
    </section>
    {report.missingRevenueCount > 0 && <p className="text-sm text-amber-800">{report.missingRevenueCount} completed jobs need recorded revenue and are excluded from the total.</p>}
    <ShopAttention />
    <section aria-labelledby="bookings-heading"><div className="mb-3 flex items-center justify-between gap-3"><h2 id="bookings-heading" className="text-xl font-semibold">Upcoming Maintiva bookings</h2><Link href="/appointments" className="text-sm font-semibold text-violet-900">View all</Link></div><div className="divide-y divide-zinc-200 border-y border-zinc-200">{report.upcoming.slice(0, 4).map((appointment) => <Link href="/appointments" key={appointment.id} className="flex flex-wrap items-center gap-4 py-4 hover:bg-zinc-50"><CalendarDays className="h-5 w-5 shrink-0 text-violet-800" /><div className="min-w-0 flex-1"><p className="font-semibold">{customerName(appointment.customerId)}</p><p className="mt-1 text-sm text-zinc-600">{vehicleName(appointment.vehicleId)}</p><p className="mt-1 text-sm text-zinc-600">{appointment.serviceNames.join(", ")}</p></div><div className="text-sm"><p>{date(appointment.scheduledStart)}</p><p className="mt-1 text-xs text-zinc-500">{formatCurrency(appointment.totalPriceCents)} estimated</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">{appointment.status.replaceAll("_", " ").toLowerCase()}</span></Link>)}{!report.upcoming.length && <p className="py-6 text-sm text-zinc-500">No upcoming Maintiva bookings.</p>}</div></section>
    <section aria-labelledby="availability-heading"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="availability-heading" className="text-xl font-semibold">Booking availability</h2><p className="mt-1 text-xs text-zinc-500">Next 7 days · {state.shop.timezone}</p></div><Link href="/settings/smart-maintenance-blocks" className="inline-flex items-center gap-2 text-sm font-semibold text-violet-900">Manage windows <ArrowRight className="h-4 w-4" /></Link></div>
      {!availability.rows.length ? <p className="mt-4 border-y border-zinc-200 py-6 text-sm text-zinc-500">No active service windows. <Link href="/settings/smart-maintenance-blocks" className="font-semibold text-violet-900">Add a booking window</Link></p> : <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Weekly service availability"><table className="w-full min-w-[780px] border-separate border-spacing-1 text-left text-xs"><thead><tr><th className="w-44 p-2 font-medium text-zinc-500">Service / window</th>{availability.days.map((day) => <th key={day} className="p-2 text-center font-medium text-zinc-600">{new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`))}</th>)}</tr></thead><tbody>{availability.rows.slice(0, 4).map((row) => <tr key={row.id}><th className="p-2 font-medium">{row.name}<span className="mt-1 block text-xs font-normal text-zinc-500">{row.blockName}</span></th>{row.days.map((cell) => <td key={cell.day} className={`h-16 rounded-md p-2 text-center ${cell.status === "OPEN" ? "bg-violet-50 text-violet-900" : cell.status === "FULL" ? "bg-amber-50 text-amber-900" : "bg-zinc-100 text-zinc-500"}`}><span className="block font-semibold">{cell.status === "OPEN" ? `${cell.slot!.remainingVehicles} open` : cell.status === "FULL" ? "Full" : "Unavailable"}</span>{cell.slot && <span className="mt-1 block">{cell.slot.label}</span>}</td>)}</tr>)}</tbody></table></div>}
      <p className="mt-3 text-xs text-zinc-500">Check your primary shop calendar before confirming. <Link href="/appointments" className="font-medium text-violet-900">Full calendar</Link></p>
    </section>
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 text-sm text-zinc-600"><span className="inline-flex items-center gap-2"><PauseCircle className="h-4 w-4" />Automated outreach disabled · No automatic SMS sends</span><Link href="/analytics" className="font-medium text-violet-900">View results</Link></footer>
  </div>;
}
