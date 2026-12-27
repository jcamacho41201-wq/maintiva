"use client";

import Link from "next/link";
import { useDemoStore } from "@/lib/demo-store";
import { forecastReadiness } from "@/lib/forecast-readiness";

export function ForecastReadiness({ vehicleId, customerId }: { vehicleId?: string; customerId?: string }) {
  const { state, ready } = useDemoStore();
  if (!ready) return null;
  const gaps = forecastReadiness(state, { vehicleId, customerId });
  if (!gaps.length) return null;
  return <section className="border-y border-amber-200 bg-amber-50 px-4 py-4" aria-label="Maintenance forecast needs information">
    <h2 className="text-base font-semibold text-amber-950">Service history needed for {gaps.length} {gaps.length === 1 ? "vehicle" : "vehicles"}</h2>
    <p className="mt-2 text-sm text-amber-900">Driving estimates update from odometer readings. Maintenance dates also need the last completed service date and mileage. A reading alone is not a completed service.</p>
    <details open={Boolean(vehicleId)} className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Review missing information</summary>
      <ul className="mt-3 space-y-4">{gaps.slice(0, 10).map(({ vehicle, forecast, missing, noAssignments }) => <li key={vehicle.id}>
        <Link href={`/vehicles/${vehicle.id}`} className="font-semibold text-violet-900 underline">{vehicle.year} {vehicle.make} {vehicle.model}</Link>
        <p className="mt-1">{forecast.annualMileage ? `Driving estimate: ${forecast.annualMileage.toLocaleString()} mi/year. Estimated mileage as of ${forecast.asOf}: ${forecast.mileage?.toLocaleString()} mi.` : "Add a dated odometer reading."}</p>
        <p className="mt-1">{noAssignments ? "No maintenance intervals assigned. Add the services this vehicle needs." : `Record last completed date/mileage for: ${missing.map((item) => item.service).join(", ")}.`}</p>
      </li>)}</ul>
      {gaps.length > 10 && <Link href="/vehicles" className="mt-3 block underline">Review all vehicles</Link>}
    </details>
  </section>;
}
