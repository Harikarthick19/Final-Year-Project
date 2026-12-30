"use client";

import * as React from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download } from "lucide-react";
import type { MlManifest } from "@/adapters/liveApiClient";
import { AiSubNav } from "@/components/ai/AiSubNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function ModelPerformanceResearchPage() {
  const [manifest, setManifest] = React.useState<MlManifest | null>(null);

  React.useEffect(() => {
    fetch("/api/ml-manifest")
      .then((r) => r.json())
      .then(setManifest)
      .catch(() => setManifest({ status: "ERROR" }));
  }, []);

  const exportJson = () => {
    if (!manifest) return;
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${manifest.active_version || "logicore-metrics"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!manifest || !manifest.active_version) {
    return (
      <div className="space-y-6">
        <h1 className="font-display text-3xl font-extrabold">Model Performance &amp; Research</h1>
        <AiSubNav />
        <Card className="p-6 text-sm text-slate-300">
          {manifest?.message || "Model training pending. Run `python -m ml.scripts.run_all` to populate real measured results."}
        </Card>
      </div>
    );
  }

  const reg = manifest.regression_experiment_a || {};
  const cls = manifest.classification_experiment_b || {};
  const comp = manifest.research_comparison_experiment_d;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
            Experiments A–E • Real Measured Output
          </span>
          <h1 className="font-display text-3xl font-extrabold">
            Model Performance &amp; GPS Masking Research
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Version <code>{manifest.active_version}</code> • {manifest.dataset?.unique_trips?.toLocaleString()} simulated trips (70/15/15 chronological split, seed {manifest.seed}) • trained in {manifest.training_seconds}s
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportJson}>
            <Download className="h-4 w-4" /> Export JSON
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            Print PDF
          </Button>
        </div>
      </div>

      <AiSubNav />

      {/* Core Hypothesis Comparison: A1 vs A2 vs A3 */}
      {comp && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            { title: "A1: Original Rules (>15m Stale)", m: comp.a1_original_rules, tone: "text-rose-400" },
            { title: "A2: Improved Rules (Gap-Decoupled)", m: comp.a2_improved_rules, tone: "text-amber-300" },
            { title: "A3: Calibrated XGBoost", m: comp.a3_learned_xgboost, tone: "text-emerald-400" },
          ].map((x) => (
            <Card key={x.title} className="p-5">
              <div className="text-xs font-semibold text-slate-300">{x.title}</div>
              <div className={`mt-2 font-display text-3xl font-extrabold tabular-nums ${x.tone}`}>
                {x.m.false_alerts_per_100_ontime} <span className="text-xs font-normal text-slate-400">false alerts / 100 on-time</span>
              </div>
              <div className="mt-2 flex gap-4 text-xs text-slate-300 tabular-nums">
                <span>Recall: {x.m.recall}</span>
                <span>Precision: {x.m.precision}</span>
                <span>F1: {x.m.f1}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Interactive GPS Masking Curve */}
      {comp?.gps_masking_curve && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Experiment D: False Alerts per 100 On-Time Trips Across 0–45m GPS Masking
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={comp.gps_masking_curve}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="masked_minutes" stroke="#94a3b8" fontSize={11} unit="m" />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f1626", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12 }} />
                  <Legend />
                  <Line type="monotone" dataKey="a1_false_alerts_per_100" name="A1 Original Rules" stroke="#f87171" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="a2_false_alerts_per_100" name="A2 Improved Rules" stroke="#fbbf24" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="a3_false_alerts_per_100" name="A3 Calibrated XGBoost" stroke="#34d399" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Experiment A Regression & Experiment B Classification Tables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Experiment A: Remaining-Time ETA Regression (Trip-Averaged)</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-white/10 bg-white/[0.04] text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Model</th>
                  <th className="px-4 py-2.5">MAE</th>
                  <th className="px-4 py-2.5">MedAE</th>
                  <th className="px-4 py-2.5">RMSE</th>
                  <th className="px-4 py-2.5">R²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 tabular-nums">
                {Object.entries(reg).map(([name, m]) => (
                  <tr key={name}>
                    <td className="px-4 py-2.5 font-semibold text-white">{name}</td>
                    <td className="px-4 py-2.5">{m.mae_min}m</td>
                    <td className="px-4 py-2.5">{m.medae_min}m</td>
                    <td className="px-4 py-2.5">{m.rmse_min}m</td>
                    <td className="px-4 py-2.5">{m.r2}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Experiment B: Late-Delivery Classification</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-white/10 bg-white/[0.04] text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Model</th>
                  <th className="px-4 py-2.5">ROC-AUC</th>
                  <th className="px-4 py-2.5">PR-AUC</th>
                  <th className="px-4 py-2.5">F1</th>
                  <th className="px-4 py-2.5">FA / 100</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 tabular-nums">
                {Object.entries(cls).map(([name, m]) => (
                  <tr key={name}>
                    <td className="px-4 py-2.5 font-semibold text-white">{name}</td>
                    <td className="px-4 py-2.5">{m.roc_auc}</td>
                    <td className="px-4 py-2.5">{m.pr_auc}</td>
                    <td className="px-4 py-2.5">{m.f1}</td>
                    <td className="px-4 py-2.5">{m.false_alerts_per_100_ontime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      {/* Publication Figures from Python Matplotlib */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {[
          { file: "model_comparison_eta.png", title: "ETA Model Comparison" },
          { file: "gps_masking_ablation.png", title: "GPS Masking False-Alert Curve" },
          { file: "roc_pr_curves.png", title: "ROC & Precision-Recall Curves" },
          { file: "shap_importance.png", title: "Global TreeSHAP Feature Importance" },
        ].map((fig) => (
          <Card key={fig.file} className="overflow-hidden p-4">
            <div className="mb-2 text-xs font-semibold text-white">{fig.title}</div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/ml-figure/${fig.file}`}
              alt={fig.title}
              className="w-full rounded-xl border border-white/10"
            />
          </Card>
        ))}
      </div>
    </div>
  );
}
