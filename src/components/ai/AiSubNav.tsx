"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const AI_TABS = [
  { label: "AI Overview", href: "/admin/ai" },
  { label: "Predictions & Risk", href: "/admin/ai/predictions" },
  { label: "Anomalies & SHAP", href: "/admin/ai/anomalies" },
  { label: "Model Research", href: "/admin/ai/model-performance" },
  { label: "Isolated Replay", href: "/admin/ai/simulation" },
  { label: "LogiCore AI", href: "/admin/ai/assistant" },
];

export function AiSubNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="AI Intelligence navigation"
      className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/15 bg-white/75 p-1.5 backdrop-blur-xl dark:bg-[#0F1626]/80"
    >
      {AI_TABS.map((tab) => {
        const active =
          pathname === tab.href ||
          (tab.href === "/admin/ai/predictions" && pathname === "/admin/ai/delay-risk") ||
          (tab.href === "/admin/ai/anomalies" && pathname === "/admin/ai/explainability") ||
          (tab.href === "/admin/ai/model-performance" && pathname === "/admin/ai/research");
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
              active
                ? "bg-gradient-to-r from-[#0071E3] to-[#0EA5E9] text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-white/[0.08]"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
