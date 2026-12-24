"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import RetentionOpportunities from "@/components/retention-opportunities";
import RetentionMessages from "@/components/retention-messages";

function RetentionActivity() {
  const params = useSearchParams();
  const tab = params.get("tab") ?? "maintenance";
  return <div className="space-y-6">
    <header><h1 className="text-2xl font-semibold">Retention Activity</h1><p className="mt-2 text-sm text-zinc-600">What Maintiva is doing to bring your customers back.</p></header>
    <nav aria-label="Retention views" className="flex flex-wrap gap-5 border-b border-zinc-200">
      {[["maintenance", "Upcoming Maintenance"], ["outreach", "Outreach Activity"], ["review", "Needs Review"]].map(([value, label]) => <Link key={value} href={`/retention?tab=${value}`} aria-current={tab === value ? "page" : undefined} className={`border-b-2 py-3 text-sm ${tab === value ? "border-violet-700 font-semibold text-violet-800" : "border-transparent text-zinc-600"}`}>{label}</Link>)}
    </nav>
    {tab === "outreach" ? <RetentionMessages /> : <RetentionOpportunities />}
    {tab === "review" && <RetentionMessages key="attention" attentionOnly />}
  </div>;
}

export default function RetentionPage() {
  return <Suspense fallback={<p role="status">Loading retention activity...</p>}><RetentionActivity /></Suspense>;
}
