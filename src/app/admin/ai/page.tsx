"use client";

import * as React from "react";
import Link from "next/link";
import { Activity, AlertTriangle, BrainCircuit, CheckCircle2, Radio, ShieldCheck } from "lucide-react";
import type { MlManifest } from "@/adapters/liveApiClient";
import { AiSubNav } from "@/components/ai/AiSubNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/useMounted";
import { calculateShipmentEta } from "@/services/etaService";
import { evaluateShipmentDelayRules } from "@/services/delayDetectionService";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function AiOverviewPage() {
  const mounted = useMounted();
  const shipments = useLogisticsStore((s) => s.shipments);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const lastTickAt = useLogisticsStore((s) => s.lastTickAt);
  const [manifest, setManifest] = React.useState<MlManifest | null>(null);

  React.useEffect(() => {
    fetch("/api/ml-manifest")
      .then((r) => r.json())
      .then(setManifest)
      .catch(() => setManifest({ status: "MODEL_TRAINING_PENDING" }));
  }, []);

  if (!mounted) return null;

  const active = shipments.filter((s) => s.status !== "DELIVERED" && s.status !== "CANCELLED");
  const completed = shipments.filter((s) => s.status === "DELIVERED");
  const onTimeCompleted = completed.filter((s) => {
    if (!s.deliveredAt) return true;
    return new Date(s.deliveredAt).getTime() <= new Date(s.expectedDeliveryAt).getTime() + 15 * 60000;
  });

  const refMs = new Date(lastTickAt || 0).getTime();
  const evaluated = active.map((sh) => {
    const eta = calculateShipmentEta(sh, new Date(refMs));
    const delay = evaluateShipmentDelayRules(sh, new Date(refMs));
    const gpsAgeMin = sh.currentLocation
      ? Math.max(0, Math.round((refMs - new Date(sh.currentLocation.updatedAt).getTime()) / 60000))
      : 999;
    const trackingHealth =
      gpsAgeMin > 45 ? "SIGNAL_UNAVAILABLE" : gpsAgeMin > 15 ? "TEMPORARY_SIGNAL_LOSS" : "HEALTHY";
    const riskBand =
      delay.isDelayed && delay.ruleTriggered !== "STALE_GPS_SIGNAL"
        ? delay.severity
        : eta.estimatedMinutesRemaining > 260
        ? "MODERATE"
        : "LOW";
    return { sh, eta, delay, gpsAgeMin, trackingHealth, riskBand };
  });

  const atRisk = evaluated.filter((x) => x.riskBand === "HIGH" || x.riskBand === "CRITICAL");
  const staleGps = evaluated.filter((x) => x.trackingHealth !== "HEALTHY");
  const modelReady = Boolean(manifest?.active_version);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
            Explainable ETA &amp; Delay Intelligence
          </span>
          <h1 className="font-display text-3xl font-extrabold">AI Operations Overview</h1>
          <p className="mt-1 text-sm text-slate-400">
            Separates GPS tracking health from delivery delay risk across active corridors.
          </p>
        </div>
        <Link href="/admin/ai/simulation">
          <Button variant="primary">Open Isolated Replay Lab</Button>
        </Link>
      </div>

      <AiSubNav />

      {/* Explicit Denominator & Model Health KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Delivery Risk Queue</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-amber-400 tabular-nums">
            {atRisk.length} / {active.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Denominator: {active.length} non-terminal shipments (current snapshot)
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Intermittent / Stale GPS</span>
            <Radio className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-sky-400 tabular-nums">
            {staleGps.length} / {active.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Signal age &gt; 15m; isolated from automatic lateness flags
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Completed On-Time Rate</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-extrabold text-emerald-400 tabular-nums">
            {completed.length ? Math.round((onTimeCompleted.length / completed.length) * 100) : 100}%
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Denominator: {completed.length} completed shipments (immutable deadline)
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Model Health &amp; Fallback</span>
            <BrainCircuit className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 font-mono text-sm font-bold text-white">
            {modelReady ? manifest?.active_version : "Rule-Based Fallback"}
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {modelReady
              ? `Trained on ${manifest?.dataset?.unique_trips?.toLocaleString()} trips`
              : "Model training pending — Haversine + improved rules active"}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4.5 w-4.5 text-sky-400" />
              Active Forecasts &amp; GPS Health Separation
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {evaluated.slice(0, 8).map(({ sh, eta, gpsAgeMin, trackingHealth, riskBand }) => (
              <Link
                key={sh.id}
                href={`/admin/ai/predictions?id=${sh.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 transition hover:border-sky-400/40"
              >
                <div>
                  <div className="font-mono font-bold text-white">{sh.trackingId}</div>
                  <div className="text-slate-400">
                    {sh.pickupLocation.city} → {sh.deliveryLocation.city} • Rem: {eta.remainingDistanceKm} km
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                    ETA {eta.estimatedMinutesRemaining}m
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      trackingHealth === "HEALTHY"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    GPS: {trackingHealth === "HEALTHY" ? "Healthy" : `${gpsAgeMin}m gap`}
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    Risk: {riskBand}
                  </span>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
              Hub Comparison (Configured vs Active)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {warehouses.map((wh) => {
              const whCount = shipments.filter((s) => s.warehouseId === wh.id).length;
              const whDelayed = shipments.filter(
                (s) => s.warehouseId === wh.id && (s.status === "DELAYED" || Boolean(s.delayReason))
              ).length;
              return (
                <div
                  key={wh.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] p-3"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {wh.city} ({wh.code})
                    </div>
                    <div className="text-slate-400">{wh.name}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-bold text-white">{whCount} shipments</div>
                    <div className="text-amber-300">{whDelayed} delayed</div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
