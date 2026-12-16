import * as React from "react";
import { SHIPMENT_STATUS_LABELS } from "@/config/constants";
import { cn } from "@/lib/utils";
import type { ShipmentPriority, ShipmentStatus } from "@/types/logistics";

const STATUS_STYLES: Record<ShipmentStatus, string> = {
  CREATED:
    "bg-[#F5F5F7] text-[#1D1D1F] dark:bg-[#23262B] dark:text-[#F5F5F7]",
  AWAITING_ASSIGNMENT:
    "bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]",
  DRIVER_ASSIGNED:
    "bg-blue-50 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]",
  OTP_VERIFICATION_PENDING:
    "bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]",
  PICKUP_CONFIRMED:
    "bg-blue-50 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]",
  IN_TRANSIT:
    "bg-blue-50 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]",
  OUT_FOR_DELIVERY:
    "bg-emerald-50 text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]",
  DELIVERED:
    "bg-emerald-50 text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]",
  DELAYED:
    "bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]",
  VERIFICATION_FAILED:
    "bg-red-50 text-[#DC2626] dark:bg-[#F87171]/15 dark:text-[#F87171]",
  DRIVER_REPLACEMENT_PENDING:
    "bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]",
  TRACKING_UNAVAILABLE:
    "bg-[#F5F5F7] text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA]",
  DELIVERY_FAILED:
    "bg-red-50 text-[#DC2626] dark:bg-[#F87171]/15 dark:text-[#F87171]",
  CANCELLED:
    "bg-[#F5F5F7] text-[#6E6E73] line-through dark:bg-[#23262B] dark:text-[#A1A1AA]",
};

export function ShipmentStatusBadge({
  status,
  className,
}: {
  status: ShipmentStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap",
        STATUS_STYLES[status],
        className
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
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
            ? "bg-[#0071E3] dark:bg-[#409CFF]"
            : "bg-current opacity-60"
        )}
      />
      {SHIPMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: ShipmentPriority }) {
  const style =
    priority === "CRITICAL"
      ? "bg-red-50 text-[#DC2626] dark:bg-[#F87171]/15 dark:text-[#F87171]"
      : priority === "EXPRESS"
      ? "bg-blue-50 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]"
      : "bg-[#F5F5F7] text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA]";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
        style
      )}
    >
      {priority.toLowerCase()}
    </span>
  );
}

export function SimulationBadge({ label = "Demo Mode" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] dark:bg-[#FBBF24]" />
      {label}
    </span>
  );
}
