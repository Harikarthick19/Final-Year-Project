"use client";

import * as React from "react";
import { Eye, Pause, Play, RotateCcw, ShieldAlert } from "lucide-react";
import { AiSubNav } from "@/components/ai/AiSubNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ScenarioState {
  label: string;
  speedKmh: number;
  gpsGapMinutes: number;
  trafficFactor: number;
  rainLevel: number;
  stoppageMinutes: number;
  routeDeviationKm: number;
  dispatchDelayMinutes: number;
  actualLate: boolean;
}

const PRESETS: ScenarioState[] = [
  {
    label: "GPS Absent 20m — Truck Arrives On Time",
    speedKmh: 54,
    gpsGapMinutes: 20,
    trafficFactor: 1.0,
    rainLevel: 0.0,
    stoppageMinutes: 0,
    routeDeviationKm: 1.2,
    dispatchDelayMinutes: 0,
    actualLate: false,
  },
  {
    label: "GPS Available — Truck Arrives Late (Heavy Traffic + Rain)",
    speedKmh: 28,
    gpsGapMinutes: 2,
    trafficFactor: 1.38,
    rainLevel: 1.2,
    stoppageMinutes: 28,
    routeDeviationKm: 2.0,
    dispatchDelayMinutes: 20,
    actualLate: true,
  },
  {
    label: "Corridor Route Deviation (>15 km)",
    speedKmh: 40,
    gpsGapMinutes: 4,
    trafficFactor: 1.05,
    rainLevel: 0.0,
    stoppageMinutes: 10,
    routeDeviationKm: 16.5,
    dispatchDelayMinutes: 5,
    actualLate: true,
  },
  {
    label: "Normal On-Time Delivery",
    speedKmh: 52,
    gpsGapMinutes: 2,
    trafficFactor: 1.0,
    rainLevel: 0.0,
    stoppageMinutes: 0,
    routeDeviationKm: 0.8,
    dispatchDelayMinutes: 0,
    actualLate: false,
  },
];

export default function IsolatedSimulationLabPage() {
  const [scenario, setScenario] = React.useState<ScenarioState>(PRESETS[0]!);
  const [running, setRunning] = React.useState(false);
  const [progress, setProgress] = React.useState(45);
  const [frozen, setFrozen] = React.useState(false);
  const [revealTruth, setRevealTruth] = React.useState(false);

  React.useEffect(() => {
    if (!running || frozen) return;
    const t = window.setInterval(() => {
      setProgress((p) => (p >= 95 ? 15 : p + 5));
    }, 900);
    return () => window.clearInterval(t);
  }, [running, frozen]);

  const remKm = Math.max(12, 495 * (1 - progress / 100));
  const a1Stale = scenario.gpsGapMinutes > 15;
  const a1Eta = Math.max(
    a1Stale ? 45 : 8,
    Math.round((remKm / Math.max(18, scenario.speedKmh / scenario.trafficFactor)) * 60)
  );
  const a1Late =
    a1Stale ||
    scenario.routeDeviationKm > 12 ||
    scenario.dispatchDelayMinutes > 30;

  const a2Health = scenario.gpsGapMinutes > 15 ? "TEMPORARY_SIGNAL_LOSS" : "HEALTHY";
  const a2Eta = Math.round(
    (remKm / Math.max(18, scenario.speedKmh / scenario.trafficFactor)) * 60 +
      scenario.stoppageMinutes
  );
  const a2Late =
    scenario.routeDeviationKm > 12 ||
    scenario.dispatchDelayMinutes > 30 ||
    scenario.stoppageMinutes > 25;

  const a3Eta = Math.round(a2Eta * (1 + 0.08 * scenario.rainLevel) + scenario.routeDeviationKm * 0.35);
  const a3Prob = Math.min(
    0.96,
    Math.max(
      0.06,
      0.1 +
        (scenario.speedKmh < 34 ? 0.3 : 0) +
        (scenario.trafficFactor > 1.2 ? 0.22 : 0) +
        (scenario.stoppageMinutes > 20 ? 0.2 : 0) +
        (scenario.routeDeviationKm > 12 ? 0.2 : 0)
    )
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-0.5 text-[11px] font-semibold text-amber-300">
            <ShieldAlert className="h-3.5 w-3.5" /> ISOLATED SIMULATION — NEVER TOUCHES LIVE RECORDS OR CUSTOMERS
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold">
            Counterfactual Replay &amp; A1 / A2 / A3 Comparison
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setRunning((r) => !r)}>
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? "Pause" : "Replay"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setFrozen((f) => !f)}>
            {frozen ? "Unfreeze Checkpoint" : "Freeze Checkpoint"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setProgress(45);
              setFrozen(false);
              setRevealTruth(false);
            }}
          >
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>
          <Button variant="primary" size="sm" onClick={() => setRevealTruth(true)}>
            <Eye className="h-4 w-4" /> Reveal Outcome
          </Button>
        </div>
      </div>

      <AiSubNav />

      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setScenario(p);
              setRevealTruth(false);
            }}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              scenario.label === p.label
                ? "border-sky-400 bg-sky-500/20 text-white"
                : "border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <Card className="p-5">
        <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4 lg:grid-cols-7">
          <label className="space-y-1">
            <span className="text-slate-400">Progress: {progress}%</span>
            <input type="range" min={10} max={90} value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Speed: {scenario.speedKmh} km/h</span>
            <input type="range" min={18} max={70} value={scenario.speedKmh} onChange={(e) => setScenario({ ...scenario, speedKmh: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">GPS Gap: {scenario.gpsGapMinutes}m</span>
            <input type="range" min={0} max={45} value={scenario.gpsGapMinutes} onChange={(e) => setScenario({ ...scenario, gpsGapMinutes: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Traffic: {scenario.trafficFactor}x</span>
            <input type="range" min={1} max={1.6} step={0.05} value={scenario.trafficFactor} onChange={(e) => setScenario({ ...scenario, trafficFactor: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Rain: {scenario.rainLevel}</span>
            <input type="range" min={0} max={1.5} step={0.25} value={scenario.rainLevel} onChange={(e) => setScenario({ ...scenario, rainLevel: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Stop: {scenario.stoppageMinutes}m</span>
            <input type="range" min={0} max={60} value={scenario.stoppageMinutes} onChange={(e) => setScenario({ ...scenario, stoppageMinutes: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Deviation: {scenario.routeDeviationKm} km</span>
            <input type="range" min={0} max={25} step={0.5} value={scenario.routeDeviationKm} onChange={(e) => setScenario({ ...scenario, routeDeviationKm: Number(e.target.value) })} className="w-full" />
          </label>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="p-5">
          <CardTitle className="text-base text-rose-300">A1: Original Repository Rules</CardTitle>
          <div className="mt-3 space-y-1.5 text-xs">
            <div><strong>Late Alert:</strong> {a1Late ? "YES (TRIGGERED)" : "NO"}</div>
            <div><strong>Estimated Remaining:</strong> {a1Eta} min</div>
            <p className="text-slate-400">
              {a1Stale ? "Stale GPS > 15m forced a delay alert + 45m floor." : "Within original static thresholds."}
            </p>
          </div>
        </Card>

        <Card className="p-5">
          <CardTitle className="text-base text-amber-300">A2: Improved Gap-Decoupled Rules</CardTitle>
          <div className="mt-3 space-y-1.5 text-xs">
            <div><strong>Tracking Health:</strong> {a2Health}</div>
            <div><strong>Late Alert:</strong> {a2Late ? "YES" : "NO"}</div>
            <div><strong>Estimated Remaining:</strong> {a2Eta} min</div>
            <p className="text-slate-400">Separates GPS signal loss from delivery lateness.</p>
          </div>
        </Card>

        <Card className="p-5">
          <CardTitle className="text-base text-emerald-300">A3: Learned XGBoost Estimate</CardTitle>
          <div className="mt-3 space-y-1.5 text-xs">
            <div><strong>Calibrated Delay Risk:</strong> {Math.round(a3Prob * 100)}% ({a3Prob >= 0.5 ? "HIGH" : "LOW"})</div>
            <div><strong>Model Remaining ETA:</strong> {a3Eta} min</div>
            <p className="text-slate-400">Uses speed, traffic, rain, stop history, and corridor priors.</p>
          </div>
        </Card>
      </div>

      {revealTruth && (
        <Card className="border-emerald-400/40 bg-emerald-500/10 p-5">
          <CardHeader className="p-0 pb-2">
            <CardTitle className="text-base text-emerald-300">
              Ground Truth Outcome Revealed
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 text-xs text-slate-200">
            Actual Delivery Result: <strong>{scenario.actualLate ? "ARRIVED LATE" : "ARRIVED ON TIME"}</strong>.{" "}
            {!scenario.actualLate && a1Late && !a2Late
              ? "Notice how A1 fired a false late alert due to the GPS gap, while A2 and A3 avoided the false alarm."
              : "Compare warning accuracy and ETA error across all three methods above."}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
