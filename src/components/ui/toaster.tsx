"use client";

import * as React from "react";
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

export function Toaster() {
  const toasts = useLogisticsStore((s) => s.toasts);
  const dismissToast = useLogisticsStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "flex items-start gap-3 rounded-xl border bg-white p-3.5 shadow-lg dark:bg-[#101828]",
            t.variant === "success"
              ? "border-emerald-200 dark:border-emerald-800"
              : t.variant === "warning"
              ? "border-amber-200 dark:border-amber-800"
              : t.variant === "error"
              ? "border-red-200 dark:border-red-800"
              : "border-[#E2E8F0] dark:border-slate-700"
          )}
        >
          <div className="mt-0.5 shrink-0">
            {t.variant === "success" && (
              <CheckCircle2 className="h-4 w-4 text-[#059669]" />
            )}
            {t.variant === "warning" && (
              <AlertTriangle className="h-4 w-4 text-[#D97706]" />
            )}
            {t.variant === "error" && (
              <AlertCircle className="h-4 w-4 text-[#DC2626]" />
            )}
            {t.variant === "default" && (
              <Info className="h-4 w-4 text-[#2563EB]" />
            )}
          </div>
          <div className="flex-1 text-xs">
            <p className="font-semibold text-[#101828] dark:text-slate-100">
              {t.title}
            </p>
            {t.description && (
              <p className="mt-0.5 text-[#64748B] dark:text-slate-400">
                {t.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
