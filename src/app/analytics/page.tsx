"use client";

import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { useDemoStore } from "@/lib/demo-store";
import { monthlyRetentionResults, retentionReport, type ReportRange } from "@/lib/retention";
import { formatCurrency } from "@/lib/utils";

function downloadCsv(rows: string[][]) {
  const content = rows.map((row) => row.map((cell) => '"' + cell.replaceAll('"', '""') + '"').join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "maintiva-roi-report.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function AnalyticsPage() {
  const { state, ready, loadError } = useDemoStore();
  const [range, setRange] = useState<ReportRange>("MONTH");
  const report = retentionReport(state, range);
  if (!ready) return <p role="status">Loading results...</p>;
  if (loadError) return <p role="alert">Results could not be loaded.</p>;
  const monthly = monthlyRetentionResults(state);
  const primary = [
    ["Recovered revenue", formatCurrency(report.recoveredRevenueCents)],
    ["Completed jobs", String(report.completedCount)],
    ["Appointments generated", String(report.appointmentsGenerated)],
    ["Customers returned", String(report.customersReturned)],
  ];
  const secondary = [
    ["Eligible customers for manual outreach (current)", String(report.eligibleCustomerCount)],
    ["Customers contacted", String(report.customersContacted)],
    ["Customer responses", String(report.customerResponses)],
    ["Appointment requests", String(report.requestCount)],
    ["Contacted customers who responded", report.responseRate === null ? "Not available" : report.responseRate + "%"],
    ["Contacted customers with a linked booking", report.bookingRate === null ? "Not available" : report.bookingRate + "%"],
    ["Estimated open opportunity value (current)", formatCurrency(report.estimatedOpportunityCents)],
    ["Estimated scheduled value (current)", formatCurrency(report.estimatedScheduledCents)],
    ["Other / unverified completed jobs (excluded)", String(report.unverifiedCompletedCount)],
    ["Other / unverified recorded revenue (excluded)", formatCurrency(report.unverifiedRevenueCents)],
  ];
  const csv = [["Metric", "Value"], ...primary, ...secondary, ["Period start", report.from], ["Period end", report.through], ["Revenue missing", String(report.missingRevenueCount)], ...monthly.flatMap((item) => [[`${item.month} recorded revenue`, formatCurrency(item.revenueCents)], [`${item.month} completed jobs`, String(item.completed)]])];
  return <div className="mx-auto max-w-6xl space-y-7">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-semibold">Results</h1><p className="mt-2 text-sm text-zinc-600">Business brought back through Maintiva.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Report period" value={range} onChange={(event) => setRange(event.target.value as ReportRange)} className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm"><option value="MONTH">This month</option><option value="30_DAYS">Last 30 days</option><option value="QUARTER">Quarter to date</option><option value="ALL">All time</option></select>
        <button onClick={() => downloadCsv(csv)} aria-label="Export CSV" title="Export CSV" className="grid h-10 w-10 place-items-center rounded-lg border border-zinc-300"><Download className="h-4 w-4" /></button>
        <button onClick={() => window.print()} aria-label="Print report" title="Print report" className="grid h-10 w-10 place-items-center rounded-lg border border-zinc-300"><Printer className="h-4 w-4" /></button>
      </div>
    </header>
    {state.shop.isDemo && <p role="status" className="border-l-4 border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">Demo workspace: example results, not real recovered business.</p>}
    <section aria-label="Business brought back" className="grid gap-6 border-y border-violet-200 bg-violet-50 px-5 py-7 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
      {primary.map(([label, value], index) => <div key={label} className="min-w-0"><h2 className="text-sm text-zinc-600">{label}</h2><p className={"mt-3 break-words font-semibold " + (index === 0 ? "text-4xl text-violet-950" : "text-3xl text-zinc-900")}>{value}</p></div>)}
    </section>
    <div className="space-y-2 text-sm text-zinc-600"><p>{report.from === "0000-01-01" ? "All time" : report.from} through {report.through} · {state.shop.timezone}</p><p>Revenue, completed jobs and returned customers use completion date. Appointments generated use creation date. Maintiva-attributed appointments only.</p>{report.missingRevenueCount > 0 && <p className="text-amber-800">{report.missingRevenueCount} completed jobs have no recorded invoice amount and are excluded from revenue.</p>}</div>
    <details className="border-y border-zinc-200 py-5"><summary className="cursor-pointer font-semibold">Outreach and future business</summary>
      <dl className="mt-5 divide-y divide-zinc-200">{secondary.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><dt className="text-zinc-600">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>
      <h3 className="mt-6 text-sm font-semibold">Monthly recorded results</h3>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="py-2">Month</th><th>Revenue</th><th>Jobs</th></tr></thead><tbody>{monthly.map((item) => <tr key={item.month} className="border-t border-zinc-200"><td className="py-2">{item.month}</td><td>{formatCurrency(item.revenueCents)}</td><td>{item.completed}</td></tr>)}</tbody></table></div>
      <p className="mt-3 text-xs text-zinc-500">Other and unverified records remain in the shop history but are excluded from Maintiva performance. Attribution requires an explicit Maintiva source and a linked opportunity, booking link, accepted request, or recorded outreach. Imported appointments are excluded.</p>
      <p className="mt-4 text-xs leading-5 text-zinc-500">Response and booking rates use customers contacted in this period. Booking conversion requires the same linked opportunity and a contact before the booking. Returns may follow older outreach and are not a conversion rate. Current opportunity and scheduled values are estimates, not recovered revenue.</p>
    </details>
  </div>;
}
