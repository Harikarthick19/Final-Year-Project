"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Bell, Search } from "lucide-react";
import { DynamicLogisticsMap } from "@/components/maps/DynamicLogisticsMap";
import { Input } from "@/components/ui/input";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { useMounted } from "@/hooks/useMounted";
import { formatTimeOnly } from "@/lib/utils";
import { calculateShipmentEta } from "@/services/etaService";
import { useLogisticsStore } from "@/stores/logisticsStore";

type LiveFilter = "ALL_ACTIVE" | "DELAYED" | "NEAR_DESTINATION";

export default function LiveTrackingPage() {
  const mounted = useMounted();
  const shipments = useLogisticsStore((s) => s.shipments);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const drivers = useLogisticsStore((s) => s.drivers);

  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<LiveFilter>("ALL_ACTIVE");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const liveShipments = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return shipments.filter((s) => {
      const isLive = [
        "PICKUP_CONFIRMED",
        "IN_TRANSIT",
        "OUT_FOR_DELIVERY",
        "DELAYED",
        "DRIVER_REPLACEMENT_PENDING",
        "TRACKING_UNAVAILABLE",
      ].includes(s.status);
      if (!isLive) return false;
      if (filter === "DELAYED" && s.status !== "DELAYED") return false;
      if (
        filter === "NEAR_DESTINATION" &&
        s.status !== "OUT_FOR_DELIVERY" &&
        s.routeProgress < 0.8
      ) {
        return false;
      }
      if (q) {
        const drv = drivers.find((d) => d.id === s.assignedDriverId);
        return (
          s.trackingId.toLowerCase().includes(q) ||
          s.deliveryLocation.city.toLowerCase().includes(q) ||
          (drv?.fullName.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [shipments, filter, search, drivers]);

  if (!mounted) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
            Live Tracking
          </h1>
          <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
            Select any shipment to center its truck and inspect the delivery route.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/delays"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E5EA] bg-white px-3.5 py-2 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#F5F5F7]"
          >
            Delay Alerts
          </Link>
          <Link
            href="/admin/notifications"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E5EA] bg-white px-3.5 py-2 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#F5F5F7]"
          >
            <Bell className="h-4 w-4" /> Messages
          </Link>
        </div>
      </div>

      {/* Desktop: 320px Left Panel + Remaining Width Map */}
      <div className="flex flex-col gap-5 lg:flex-row">
        <aside className="flex h-[580px] w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-[#E5E5EA] bg-white dark:border-[#2A2D34] dark:bg-[#1A1C20] lg:w-[320px]">
          <div className="space-y-3 border-b border-[#E5E5EA] p-4 dark:border-[#2A2D34]">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-[#6E6E73]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search shipment or driver..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL_ACTIVE", label: "Active" },
                  { id: "DELAYED", label: "Delayed" },
                  { id: "NEAR_DESTINATION", label: "Near Destination" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    filter === f.id
                      ? "bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#101114]"
                      : "bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] dark:bg-[#23262B] dark:text-[#A1A1AA]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {liveShipments.map((sh) => {
              const drv = drivers.find((d) => d.id === sh.assignedDriverId);
              const eta = calculateShipmentEta(sh);
              const selected = selectedId === sh.id;
              return (
                <div
                  key={sh.id}
                  onClick={() => setSelectedId(sh.id)}
                  className={`cursor-pointer rounded-xl p-3 transition ${
                    selected
                      ? "bg-[#0071E3]/8 ring-1 ring-[#0071E3] dark:bg-[#409CFF]/12 dark:ring-[#409CFF]"
                      : "bg-[#F5F5F7]/65 hover:bg-[#F5F5F7] dark:bg-[#23262B]/60 dark:hover:bg-[#23262B]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {sh.trackingId}
                    </span>
                    <ShipmentStatusBadge status={sh.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    {drv?.fullName ?? "Driver pending"} • {sh.deliveryLocation.city}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="tabular-nums text-[#6E6E73] dark:text-[#A1A1AA]">
                      ETA {formatTimeOnly(sh.revisedEtaAt ?? eta.estimatedArrivalIso)}
                    </span>
                    <Link
                      href={`/admin/shipments/${sh.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-0.5 font-medium text-[#0071E3] hover:underline dark:text-[#409CFF]"
                    >
                      Details <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
            {liveShipments.length === 0 && (
              <p className="py-10 text-center text-sm text-[#6E6E73]">
                No shipments match this filter.
              </p>
            )}
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <DynamicLogisticsMap
            shipments={liveShipments}
            warehouses={warehouses}
            selectedShipmentId={selectedId}
            onSelectShipment={setSelectedId}
            heightClass="h-[580px]"
            showLegend
            showBottomBar
          />
        </div>
      </div>
    </div>
  );
}
