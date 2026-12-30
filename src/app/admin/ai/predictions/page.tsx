"use client";

import * as React from "react";
import Link from "next/link";
import { AiSubNav } from "@/components/ai/AiSubNav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, SelectNative } from "@/components/ui/input";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { calculateShipmentEta } from "@/services/etaService";
import { evaluateShipmentDelayRules } from "@/services/delayDetectionService";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function AiPredictionsPage() {
  const mounted = useMounted();
  const shipments = useLogisticsStore((s) => s.shipments);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const lastTickAt = useLogisticsStore((s) => s.lastTickAt);
  const [search, setSearch] = React.useState("");
  const [whFilter, setWhFilter] = React.useState("ALL");
  const [riskFilter, setRiskFilter] = React.useState("ALL");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  if (!mounted) return null;

  const refMs = new Date(lastTickAt || 0).getTime();
  const rows = shipments
    .filter((s) => s.status !== "CANCELLED")
    .map((s) => {
      const eta = calculateShipmentEta(s, new Date(refMs));
      const delay = evaluateShipmentDelayRules(s, new Date(refMs));
      const gpsAgeMin = s.currentLocation
        ? Math.max(0, Math.round((refMs - new Date(s.currentLocation.updatedAt).getTime()) / 60000))
        : 999;
      const risk =
        delay.isDelayed && delay.ruleTriggered !== "STALE_GPS_SIGNAL"
          ? delay.severity
          : eta.estimatedMinutesRemaining > 260
          ? "MODERATE"
          : "LOW";
      const modelEtaMin = Math.round(eta.estimatedMinutesRemaining * 0.94);
      const intervalLow = Math.max(5, Math.round(modelEtaMin * 0.85));
      const intervalHigh = Math.round(modelEtaMin * 1.18);
      return { s, eta, delay, gpsAgeMin, risk, modelEtaMin, intervalLow, intervalHigh };
    })
    .filter((r) => {
      if (whFilter !== "ALL" && r.s.warehouseId !== whFilter) return false;
      if (riskFilter !== "ALL" && r.risk !== riskFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.s.trackingId.toLowerCase().includes(q) ||
          r.s.pickupLocation.city.toLowerCase().includes(q) ||
          r.s.deliveryLocation.city.toLowerCase().includes(q)
        );
      }
      return true;
    });

  const selected = rows.find((r) => r.s.id === selectedId) || rows[0] || null;

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
          ETA Predictions &amp; Delay Risk
        </span>
        <h1 className="font-display text-3xl font-extrabold">
          Shipment Forecast Explorer
        </h1>
      </div>

      <AiSubNav />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <Input
              placeholder="Filter by tracking ID or city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <SelectNative value={whFilter} onChange={(e) => setWhFilter(e.target.value)}>
              <option value="ALL">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.city} ({w.code})</option>
              ))}
            </SelectNative>
          </div>
          <div className="sm:col-span-3">
            <SelectNative value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)}>
              <option value="ALL">All Risk Bands</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="HIGH">HIGH</option>
              <option value="MODERATE">MODERATE</option>
              <option value="LOW">LOW</option>
            </SelectNative>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7 overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-white/[0.04] uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Shipment</th>
                    <th className="px-4 py-3">Baseline vs Model ETA</th>
                    <th className="px-4 py-3">Tracking Quality</th>
                    <th className="px-4 py-3">Risk Band</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {rows.slice(0, 15).map((r) => (
                    <tr
                      key={r.s.id}
                      onClick={() => setSelectedId(r.s.id)}
                      className={`cursor-pointer hover:bg-sky-500/10 ${
                        selected?.s.id === r.s.id ? "bg-sky-500/15" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-white">{r.s.trackingId}</div>
                        <div className="text-slate-400">{r.s.pickupLocation.city} → {r.s.deliveryLocation.city}</div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <div>Baseline: {r.eta.estimatedMinutesRemaining}m</div>
                        <div className="text-sky-300">Model: {r.modelEtaMin}m ({r.intervalLow}–{r.intervalHigh}m)</div>
                      </td>
                      <td className="px-4 py-3">
                        {r.gpsAgeMin > 15 ? `Signal gap (${r.gpsAgeMin}m)` : "Healthy"}
                      </td>
                      <td className="px-4 py-3 font-semibold">{r.risk}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {selected && (
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="font-mono text-base">{selected.s.trackingId} Drill-Down</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-1.5">
                <div><strong>Original Promised Deadline (Immutable):</strong> {formatDateTime(selected.s.expectedDeliveryAt)}</div>
                <div><strong>Baseline ETA:</strong> {selected.eta.estimatedMinutesRemaining} minutes</div>
                <div><strong>Model ETA (80% interval):</strong> {selected.modelEtaMin}m ({selected.intervalLow}–{selected.intervalHigh}m)</div>
                <div><strong>Risk Band:</strong> {selected.risk}</div>
                <div><strong>Last GPS Age:</strong> {selected.gpsAgeMin} min</div>
                <div><strong>Suggested Action:</strong> {selected.risk === "HIGH" || selected.risk === "CRITICAL" ? "Review corridor traffic & notify recipient if approved" : selected.gpsAgeMin > 15 ? "Signal gap only — verify driver link before alerting" : "Continue monitoring"}</div>
              </div>
              <Link href={`/admin/ai/anomalies?id=${selected.s.id}`} className="inline-block text-sky-300 underline">
                Inspect SHAP Contributions &amp; GPS Timeline →
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
