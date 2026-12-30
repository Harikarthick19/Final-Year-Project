"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Bell, Radio, Search } from "lucide-react";
import { DynamicLogisticsMap } from "@/components/maps/DynamicLogisticsMap";
import { Button } from "@/components/ui/button";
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
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-widest text-[#0071E3] uppercase dark:text-sky-400">
            <Radio className="h-3.5 w-3.5 animate-pulse" /> Real-Time GPS Radar
          </span>
          <h1 className="mt-0.5 font-display text-[28px] font-extrabold text-[#0F172A] dark:text-white sm:text-[32px]">
            Live Tracking
          </h1>
          <p className="mt-1 text-sm text-[#526075] dark:text-slate-300">
            Select any shipment to center its vehicle and inspect live corridor telemetry.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/admin/delays">
            <Button variant="outline" size="sm">
              Delay Alerts
            </Button>
          </Link>
          <Link href="/admin/notifications">
            <Button variant="outline" size="sm">
              <Bell className="h-4 w-4" /> Messages
            </Button>
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row">
        <aside className="flex h-[590px] w-full shrink-0 flex-col overflow-hidden rounded-3xl border border-white/80 bg-white/82 shadow-[0_20px_50px_-16px_rgba(15,23,42,0.16)] backdrop-blur-2xl dark:border-white/12 dark:bg-[#0F1626]/84 lg:w-[335px]">
          <div className="space-y-3 border-b border-slate-200/70 p-4 dark:border-white/10">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-[#0071E3] dark:text-sky-400" />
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
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    filter === f.id
                      ? "bg-gradient-to-r from-[#0071E3] to-[#0EA5E9] text-white shadow-md"
                      : "border border-slate-200/70 bg-slate-100/70 text-[#526075] hover:text-[#0F172A] dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {liveShipments.map((sh) => {
              const drv = drivers.find((d) => d.id === sh.assignedDriverId);
              const eta = calculateShipmentEta(sh);
              const selected = selectedId === sh.id;
              return (
                <div
                  key={sh.id}
                  onClick={() => setSelectedId(sh.id)}
                  className={`cursor-pointer rounded-2xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5 ${
                    selected
                      ? "border-[#0071E3]/60 bg-[#0071E3]/12 shadow-md dark:border-sky-400/60 dark:bg-sky-500/18"
                      : "border-slate-200/60 bg-slate-100/65 hover:border-sky-400/30 hover:bg-white dark:border-white/8 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-[#0F172A] dark:text-white">
                      {sh.trackingId}
                    </span>
                    <ShipmentStatusBadge status={sh.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#526075] dark:text-slate-300">
                    {drv?.fullName ?? "Driver pending"} • {sh.deliveryLocation.city}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="tabular-nums text-[#526075] dark:text-slate-400">
                      ETA {formatTimeOnly(sh.revisedEtaAt ?? eta.estimatedArrivalIso)}
                    </span>
                    <Link
                      href={`/admin/shipments/${sh.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-0.5 font-semibold text-[#0071E3] hover:underline dark:text-[#38BDF8]"
                    >
                      Details <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
            {liveShipments.length === 0 && (
              <p className="py-10 text-center text-sm text-[#526075] dark:text-slate-400">
                No shipments match this filter.
              </p>
            )}
          </div>
        </aside>

        <div className="min-w-0 flex-1 rounded-3xl border border-white/80 bg-white/75 p-2 shadow-[0_26px_64px_-20px_rgba(15,23,42,0.18)] backdrop-blur-2xl dark:border-white/12 dark:bg-[#0F1626]/82">
          <DynamicLogisticsMap
            shipments={liveShipments}
            warehouses={warehouses}
            selectedShipmentId={selectedId}
            onSelectShipment={setSelectedId}
            heightClass="h-[572px]"
            showLegend
            showBottomBar
          />
        </div>
      </div>
    </div>
  );
}
