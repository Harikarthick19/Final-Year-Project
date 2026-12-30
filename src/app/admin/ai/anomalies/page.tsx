"use client";

import * as React from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AiSubNav } from "@/components/ai/AiSubNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/useMounted";
import { calculateShipmentEta } from "@/services/etaService";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function AiAnomaliesExplainabilityPage() {
  const mounted = useMounted();
  const shipments = useLogisticsStore((s) => s.shipments);
  const lastTickAt = useLogisticsStore((s) => s.lastTickAt);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [reviewedIds, setReviewedIds] = React.useState<Record<string, string>>({});

  if (!mounted) return null;

  const refMs = new Date(lastTickAt || 0).getTime();
  const active = shipments.filter((s) => s.status !== "CANCELLED");
  const selected = active.find((s) => s.id === selectedId) || active[0];
  if (!selected) return null;

  const eta = calculateShipmentEta(selected, new Date(refMs));
  const gpsAgeMin = selected.currentLocation
    ? Math.max(0, Math.round((refMs - new Date(selected.currentLocation.updatedAt).getTime()) / 60000))
    : 999;
  const speed = selected.currentLocation?.speedKmh ?? 44;

  const classification =
    gpsAgeMin > 45
      ? "INSUFFICIENT_DATA"
      : gpsAgeMin > 15
      ? "TEMPORARY_SIGNAL_LOSS"
      : speed < 2 && selected.routeProgress > 0.05 && selected.routeProgress < 0.95
      ? "OBSERVED_STOP"
      : "NORMAL_MOVEMENT";

  const waterfallData = [
    { feature: "Remaining Distance", impact: Number((eta.remainingDistanceKm * 0.16).toFixed(1)) },
    { feature: "Speed vs Corridor", impact: Number(((45 - speed) * 0.55).toFixed(1)) },
    { feature: "Peak Traffic Window", impact: eta.trafficFactor > 1 ? 14.2 : -6.5 },
    { feature: "GPS Signal Age", impact: gpsAgeMin > 15 ? 2.4 : -1.2 },
    { feature: "Route Progress", impact: Number((-selected.routeProgress * 18).toFixed(1)) },
  ];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
          GPS Reliability &amp; Explainability
        </span>
        <h1 className="font-display text-3xl font-extrabold">
          Anomalies &amp; Feature Contributions
        </h1>
      </div>

      <AiSubNav />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Select Shipment</CardTitle>
          </CardHeader>
          <CardContent className="max-h-[460px] space-y-2 overflow-y-auto text-xs">
            {active.slice(0, 12).map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={() => setSelectedId(sh.id)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  selected.id === sh.id
                    ? "border-sky-400 bg-sky-500/15"
                    : "border-white/10 bg-white/[0.04] hover:border-white/25"
                }`}
              >
                <div className="font-mono font-bold text-white">{sh.trackingId}</div>
                <div className="text-slate-400">
                  {sh.pickupLocation.city} → {sh.deliveryLocation.city}
                </div>
              </button>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-mono text-base">
                {selected.trackingId} — {classification}
              </CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setReviewedIds((prev) => ({
                    ...prev,
                    [selected.id]: new Date().toLocaleTimeString(),
                  }))
                }
              >
                {reviewedIds[selected.id]
                  ? `Reviewed at ${reviewedIds[selected.id]}`
                  : "Mark Operator Reviewed"}
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-slate-400">Tracking Health</div>
                <div className="mt-1 font-bold text-sky-300">
                  {gpsAgeMin > 15 ? `Signal Gap (${gpsAgeMin}m)` : "Healthy"}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-slate-400">Last Usable Speed</div>
                <div className="mt-1 font-bold text-white">{speed} km/h</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-slate-400">Explanation Timestamp</div>
                <div className="mt-1 font-bold text-white">{new Date(refMs).toLocaleTimeString()}</div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Individual ETA Feature Contributions (Minutes)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfallData} layout="vertical" margin={{ left: 30, right: 20 }}>
                    <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                    <YAxis type="category" dataKey="feature" width={135} stroke="#cbd5e1" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0f1626", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12 }}
                    />
                    <Bar dataKey="impact" radius={[4, 4, 4, 4]}>
                      {waterfallData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.impact >= 0 ? "#f59e0b" : "#10b981"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 text-[11px] text-slate-400">
                Observable model contributions in minutes relative to corridor baseline. Anomaly indicators alone never establish driver misconduct or breakdown certainty.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
