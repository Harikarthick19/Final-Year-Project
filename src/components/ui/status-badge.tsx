import * as React from "react";
import { SHIPMENT_STATUS_LABELS } from "@/config/constants";
import { cn } from "@/lib/utils";
import type { ShipmentPriority, ShipmentStatus } from "@/types/logistics";

const STATUS_STYLES: Record<ShipmentStatus, string> = {
  CREATED:
    "border-slate-200/80 bg-slate-100/90 text-[#0F172A] dark:border-white/10 dark:bg-white/10 dark:text-[#F8FAFC]",
  AWAITING_ASSIGNMENT:
    "border-amber-200/80 bg-amber-50/90 text-[#D97706] dark:border-amber-400/25 dark:bg-amber-500/15 dark:text-[#FBBF24]",
  DRIVER_ASSIGNED:
    "border-sky-200/80 bg-sky-50/90 text-[#0071E3] dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-[#38BDF8]",
  OTP_VERIFICATION_PENDING:
    "border-amber-200/80 bg-amber-50/90 text-[#D97706] dark:border-amber-400/25 dark:bg-amber-500/15 dark:text-[#FBBF24]",
  PICKUP_CONFIRMED:
    "border-sky-200/80 bg-sky-50/90 text-[#0071E3] dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-[#38BDF8]",
  IN_TRANSIT:
    "border-sky-200/80 bg-sky-50/90 text-[#0071E3] shadow-[0_0_16px_-6px_rgba(14,165,233,0.45)] dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-[#38BDF8]",
  OUT_FOR_DELIVERY:
    "border-emerald-200/80 bg-emerald-50/90 text-[#16865C] shadow-[0_0_16px_-6px_rgba(16,185,129,0.4)] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#34D399]",
  DELIVERED:
    "border-emerald-200/80 bg-emerald-50/90 text-[#16865C] dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-[#34D399]",
  DELAYED:
    "border-amber-200/80 bg-amber-50/90 text-[#D97706] shadow-[0_0_16px_-6px_rgba(245,158,11,0.45)] dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-[#FBBF24]",
  VERIFICATION_FAILED:
    "border-rose-200/80 bg-rose-50/90 text-[#DC2626] dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-[#F87171]",
  DRIVER_REPLACEMENT_PENDING:
    "border-amber-200/80 bg-amber-50/90 text-[#D97706] dark:border-amber-400/25 dark:bg-amber-500/15 dark:text-[#FBBF24]",
  TRACKING_UNAVAILABLE:
    "border-slate-200/80 bg-slate-100/90 text-[#6E6E73] dark:border-white/10 dark:bg-white/10 dark:text-[#94A3B8]",
  DELIVERY_FAILED:
    "border-rose-200/80 bg-rose-50/90 text-[#DC2626] dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-[#F87171]",
  CANCELLED:
    "border-slate-200/80 bg-slate-100/90 text-[#6E6E73] line-through dark:border-white/10 dark:bg-white/10 dark:text-[#94A3B8]",
};

const LIVE_PULSE_STATUSES = new Set<ShipmentStatus>([
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELAYED",
  "DRIVER_REPLACEMENT_PENDING",
]);

export function ShipmentStatusBadge({
  status,
  className,
}: {
  status: ShipmentStatus;
  className?: string;
}) {
  const isLive = LIVE_PULSE_STATUSES.has(status);
  const dotColor =
    status === "DELIVERED" || status === "OUT_FOR_DELIVERY"
      ? "bg-[#16865C] dark:bg-[#34D399]"
      : status === "DELAYED" ||
        status === "DRIVER_REPLACEMENT_PENDING" ||
        status === "OTP_VERIFICATION_PENDING" ||
        status === "AWAITING_ASSIGNMENT"
      ? "bg-[#D97706] dark:bg-[#FBBF24]"
      : status === "VERIFICATION_FAILED" || status === "DELIVERY_FAILED"
      ? "bg-[#DC2626] dark:bg-[#F87171]"
      : status === "IN_TRANSIT"
      ? "bg-[#0071E3] dark:bg-[#38BDF8]"
      : "bg-current opacity-60";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap backdrop-blur-sm",
        STATUS_STYLES[status],
        className
      )}
    >
      <span className="relative flex h-2 w-2 items-center justify-center">
        {isLive && (
          <span
            className={cn(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
              dotColor
            )}
          />
        )}
        <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", dotColor)} />
      </span>
      {SHIPMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: ShipmentPriority }) {
  const style =
    priority === "CRITICAL"
      ? "border-rose-200/80 bg-rose-50/90 text-[#DC2626] dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-[#F87171]"
      : priority === "EXPRESS"
      ? "border-sky-200/80 bg-sky-50/90 text-[#0071E3] dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-[#38BDF8]"
      : "border-slate-200/80 bg-slate-100/90 text-[#6E6E73] dark:border-white/10 dark:bg-white/10 dark:text-[#94A3B8]";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize",
        style
      )}
    >
      {priority.toLowerCase()}
    </span>
  );
}

export function SimulationBadge({ label = "Demo Mode" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-50/90 px-2.5 py-1 text-xs font-medium text-[#D97706] shadow-xs backdrop-blur-sm dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-[#FBBF24]">
      <span className="relative flex h-2 w-2 items-center justify-center">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
      </span>
      {label}
    </span>
  );
}
