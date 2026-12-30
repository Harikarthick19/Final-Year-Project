"use client";

import * as React from "react";
import { Bot, Send } from "lucide-react";
import { apiFetch } from "@/adapters/liveApiClient";
import { AiSubNav } from "@/components/ai/AiSubNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useMounted } from "@/hooks/useMounted";
import { evaluateShipmentDelayRules } from "@/services/delayDetectionService";
import { useLogisticsStore } from "@/stores/logisticsStore";

const QUICK_PROMPTS = [
  { label: "Which shipments are at risk today?", lang: "English" },
  { label: "Why did this ETA change?", lang: "English" },
  { label: "Show vehicles with stale GPS", lang: "English" },
  { label: "Explain this failed pickup in Tamil", lang: "Tamil" },
  { label: "Which warehouse has the highest delay rate?", lang: "English" },
  { label: "Compare this week with last week", lang: "English" },
];

export default function LogiCoreAssistantPage() {
  const mounted = useMounted();
  const integrationMode = useLogisticsStore((s) => s.integrationMode);
  const shipments = useLogisticsStore((s) => s.shipments);
  const warehouses = useLogisticsStore((s) => s.warehouses);

  const [query, setQuery] = React.useState("");
  const [language, setLanguage] = React.useState<"English" | "Tamil">("English");
  const [messages, setMessages] = React.useState<
    Array<{ role: "user" | "assistant"; text: string; meta?: string; citations?: string[] }>
  >([]);

  if (!mounted) return null;

  const runLocalScopedFallback = (q: string, lang: "English" | "Tamil") => {
    const delayed = shipments.filter((s) => s.status === "DELAYED" || evaluateShipmentDelayRules(s).isDelayed);
    const stale = shipments.filter((s) => {
      if (!s.currentLocation) return false;
      return (Date.now() - new Date(s.currentLocation.updatedAt).getTime()) / 60000 > 15;
    });
    const byWh = warehouses.map((w) => {
      const ws = shipments.filter((s) => s.warehouseId === w.id);
      const wd = ws.filter((s) => s.status === "DELAYED").length;
      return { city: w.city, rate: ws.length ? Math.round((wd / ws.length) * 100) : 0 };
    }).sort((a, b) => b.rate - a.rate);

    const isTa = lang === "Tamil" || q.toLowerCase().includes("tamil");
    const answer = isTa
      ? `கட்டமைக்கப்பட்ட பகுப்பாய்வு (Structured Analytics Fallback): மொத்த ${shipments.length} சரக்குகளில் ${delayed.length} தாமத அபாயத்தில் உள்ளன (${delayed.slice(0, 3).map((s) => s.trackingId).join(", ") || "இல்லை"}). ${stale.length} வாகனங்கள் பழைய GPS சிக்னலில் உள்ளன. அதிக தாமத விகிதம் கொண்ட கிடங்கு: ${byWh[0]?.city || "N/A"} (${byWh[0]?.rate || 0}%).`
      : `Structured analytics fallback (Ollama unavailable): Across ${shipments.length} permitted shipments, ${delayed.length} show delay risk (${delayed.slice(0, 4).map((s) => s.trackingId).join(", ") || "none"}) and ${stale.length} have stale GPS (>15m). Highest delay rate hub: ${byWh[0]?.city || "N/A"} (${byWh[0]?.rate || 0}%).`;

    return {
      answer,
      meta: `STRUCTURED_ANALYTICS_FALLBACK • ${new Date().toLocaleTimeString()}`,
      citations: delayed.slice(0, 4).map((s) => s.trackingId),
    };
  };

  const ask = async (text: string, langOverride?: "English" | "Tamil") => {
    const q = text.trim();
    if (!q) return;
    const activeLang = langOverride || language;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setQuery("");

    if (integrationMode === "api") {
      try {
        const res = await apiFetch<{
          answer: string;
          mode: string;
          cited_shipments: string[];
          timestamp: string;
        }>("/api/ai/assistant/query", {
          method: "POST",
          body: JSON.stringify({ query: q, language: activeLang }),
        });
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: res.answer,
            meta: `${res.mode} • ${new Date(res.timestamp).toLocaleTimeString()}`,
            citations: res.cited_shipments,
          },
        ]);
        return;
      } catch {
        // fall through to structured local analytics fallback
      }
    }

    const fb = runLocalScopedFallback(q, activeLang);
    setMessages((prev) => [
      ...prev,
      { role: "assistant", text: fb.answer, meta: fb.meta, citations: fb.citations },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
            Scoped Operational Copilot (EN &amp; TA)
          </span>
          <h1 className="font-display text-3xl font-extrabold">LogiCore AI Assistant</h1>
          <p className="mt-1 text-xs text-slate-400">
            Uses optional local Ollama when available with an honestly labelled structured analytics fallback. Never exposes unpermitted warehouses or PII.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(["English", "Tamil"] as const).map((l) => (
            <Button
              key={l}
              size="sm"
              variant={language === l ? "primary" : "outline"}
              onClick={() => setLanguage(l)}
            >
              {l}
            </Button>
          ))}
        </div>
      </div>

      <AiSubNav />

      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => ask(p.label, p.lang as "English" | "Tamil")}
            className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-slate-200 transition hover:border-sky-400/50 hover:bg-sky-500/15"
          >
            {p.label}
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="max-h-[380px] space-y-3 overflow-y-auto">
            {messages.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-400">
                <Bot className="mx-auto mb-2 h-7 w-7 text-sky-400" />
                Ask a scoped operational question in English or Tamil above.
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-2xl p-3.5 text-xs ${
                  m.role === "user"
                    ? "ml-auto max-w-xl bg-sky-500/20 text-white"
                    : "mr-auto max-w-2xl border border-white/10 bg-white/[0.04] text-slate-200"
                }`}
              >
                <div>{m.text}</div>
                {m.citations && m.citations.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.citations.map((c) => (
                      <span key={c} className="rounded bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                        {c}
                      </span>
                    ))}
                  </div>
                )}
                {m.meta && <div className="mt-1.5 text-[10px] text-slate-400">{m.meta}</div>}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(query);
            }}
            className="flex gap-2"
          >
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                language === "Tamil"
                  ? "தமிழில் அல்லது ஆங்கிலத்தில் கேளுங்கள்..."
                  : "Ask about at-risk shipments, stale GPS, ETA changes, or hub delay rates..."
              }
            />
            <Button type="submit" variant="primary">
              <Send className="h-4 w-4" /> Ask
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
