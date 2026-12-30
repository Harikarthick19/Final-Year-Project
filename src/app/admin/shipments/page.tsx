"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Navigation,
  Package,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, SelectNative } from "@/components/ui/input";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { Tilt3D } from "@/components/ui/tilt-3d";
import { useMounted } from "@/hooks/useMounted";
import { cn, exportRowsToCsv, formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { Shipment } from "@/types/logistics";

type StatusTab = "ALL" | "AWAITING_PICKUP" | "IN_TRANSIT" | "DELIVERED" | "DELAYED";

function matchesTab(s: Shipment, tab: StatusTab): boolean {
  if (tab === "ALL") return true;
  if (tab === "AWAITING_PICKUP") {
    return [
      "CREATED",
      "AWAITING_ASSIGNMENT",
      "DRIVER_ASSIGNED",
      "OTP_VERIFICATION_PENDING",
      "VERIFICATION_FAILED",
      "PICKUP_CONFIRMED",
    ].includes(s.status);
  }
  if (tab === "IN_TRANSIT") {
    return ["IN_TRANSIT", "OUT_FOR_DELIVERY", "DRIVER_REPLACEMENT_PENDING"].includes(
      s.status
    );
  }
  if (tab === "DELIVERED") return s.status === "DELIVERED";
  if (tab === "DELAYED") return s.status === "DELAYED" || Boolean(s.delayReason);
  return true;
}

function ShipmentsContent() {
  const mounted = useMounted();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as StatusTab) || "ALL";

  const shipments = useLogisticsStore((s) => s.shipments);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);

  const [tab, setTab] = React.useState<StatusTab>(initialTab);
  const [search, setSearch] = React.useState("");
  const [warehouseFilter, setWarehouseFilter] = React.useState("ALL");
  const [sortBy, setSortBy] = React.useState<"recent" | "eta">("recent");

  const counts: Record<StatusTab, number> = React.useMemo(
    () => ({
      ALL: shipments.length,
      AWAITING_PICKUP: shipments.filter((s) => matchesTab(s, "AWAITING_PICKUP")).length,
      IN_TRANSIT: shipments.filter((s) => matchesTab(s, "IN_TRANSIT")).length,
      DELIVERED: shipments.filter((s) => matchesTab(s, "DELIVERED")).length,
      DELAYED: shipments.filter((s) => matchesTab(s, "DELAYED")).length,
    }),
    [shipments]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return shipments
      .filter((s) => {
        if (!matchesTab(s, tab)) return false;
        if (warehouseFilter !== "ALL" && s.warehouseId !== warehouseFilter) {
          return false;
        }
        if (q) {
          const drv = drivers.find((d) => d.id === s.assignedDriverId);
          const veh = vehicles.find((v) => v.id === s.assignedVehicleId);
          return (
            s.trackingId.toLowerCase().includes(q) ||
            s.orderId.toLowerCase().includes(q) ||
            s.customer.name.toLowerCase().includes(q) ||
            s.deliveryLocation.city.toLowerCase().includes(q) ||
            (drv?.fullName.toLowerCase().includes(q) ?? false) ||
            (veh?.registrationNumber.toLowerCase().includes(q) ?? false)
          );
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === "eta"
          ? a.expectedDeliveryAt.localeCompare(b.expectedDeliveryAt)
          : b.createdAt.localeCompare(a.createdAt)
      );
  }, [shipments, tab, warehouseFilter, search, sortBy, drivers, vehicles]);

  if (!mounted) return null;

  const stageCards: Array<{
    id: StatusTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    glow: string;
  }> = [
    {
      id: "ALL",
      label: "All Shipments",
      icon: Package,
      accent: "from-slate-500 to-slate-300",
      glow: "rgba(148, 163, 184, 0.2)",
    },
    {
      id: "AWAITING_PICKUP",
      label: "Awaiting Pickup",
      icon: Clock,
      accent: "from-amber-500 to-orange-400",
      glow: "rgba(245, 158, 11, 0.22)",
    },
    {
      id: "IN_TRANSIT",
      label: "In Transit",
      icon: Navigation,
      accent: "from-[#0071E3] to-[#38BDF8]",
      glow: "rgba(56, 189, 248, 0.25)",
    },
    {
      id: "DELIVERED",
      label: "Delivered",
      icon: CheckCircle2,
      accent: "from-[#16865C] to-[#34D399]",
      glow: "rgba(52, 211, 153, 0.22)",
    },
    {
      id: "DELAYED",
      label: "Delayed",
      icon: AlertTriangle,
      accent: "from-rose-500 to-amber-500",
      glow: "rgba(244, 63, 94, 0.22)",
    },
  ];

  const handleExport = () => {
    exportRowsToCsv(
      "shipments.csv",
      filtered.map((s) => ({
        ShipmentID: s.trackingId,
        OrderID: s.orderId,
        Customer: s.customer.name,
        Origin: s.pickupLocation.city,
        Destination: s.deliveryLocation.city,
        Status: s.status,
        ExpectedDelivery: s.revisedEtaAt ?? s.expectedDeliveryAt,
      }))
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold tracking-widest text-[#0071E3] uppercase dark:text-sky-400">
            Logistics Pipeline
          </span>
          <h1 className="mt-0.5 font-display text-[28px] font-extrabold text-[#0F172A] dark:text-white sm:text-[34px]">
            Shipments Hub
          </h1>
          <p className="mt-1 text-sm text-[#526075] dark:text-slate-300">
            Interactive 3D pipeline view across all warehouse dispatches and live routes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/admin/warehouses">
            <Button variant="outline" size="default">
              <Building2 className="h-4 w-4" /> Warehouses
            </Button>
          </Link>
          <Button variant="outline" size="default" onClick={handleExport}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Link href="/admin/shipments/create">
            <Button variant="primary" size="default">
              <Plus className="h-4 w-4" /> New Shipment
            </Button>
          </Link>
        </div>
      </div>

      {/* 3D Interactive Pipeline Stage Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stageCards.map((st, idx) => {
          const Icon = st.icon;
          const active = tab === st.id;
          const total = Math.max(1, counts.ALL);
          const ratio = Math.round((counts[st.id] / total) * 100);
          return (
            <motion.div
              key={st.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.04 }}
            >
              <Tilt3D
                maxTilt={8}
                spotlightColor={st.glow}
                onClick={() => setTab(st.id)}
                className={cn(
                  "rounded-2xl border p-4 backdrop-blur-xl transition-all",
                  active
                    ? "border-[#0071E3]/65 bg-gradient-to-br from-[#0071E3]/15 via-white/90 to-sky-400/10 shadow-[0_18px_40px_-14px_rgba(14,165,233,0.4)] dark:border-sky-400/65 dark:from-sky-500/20 dark:via-[#0F1626]/90 dark:to-cyan-500/10"
                    : "border-white/75 bg-white/80 hover:border-[#0071E3]/35 dark:border-white/10 dark:bg-[#0F1626]/80 dark:hover:border-sky-400/35"
                )}
              >
                <div
                  style={{ transform: "translateZ(18px)" }}
                  className="flex items-center justify-between"
                >
                  <span className="text-xs font-semibold text-[#526075] dark:text-slate-300">
                    {st.label}
                  </span>
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      active ? "text-[#0071E3] dark:text-sky-300" : "text-slate-400"
                    )}
                  />
                </div>
                <div
                  style={{ transform: "translateZ(26px)" }}
                  className="mt-2 font-display text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-white"
                >
                  {counts[st.id]}
                </div>
                <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${st.accent}`}
                    style={{ width: `${Math.max(10, ratio)}%` }}
                  />
                </div>
              </Tilt3D>
            </motion.div>
          );
        })}
      </div>

      {/* Search & Filters Glass Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#0071E3] dark:text-sky-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by shipment ID, order ID, customer, driver, or vehicle..."
              className="pl-10"
            />
          </div>
          <div className="sm:col-span-3">
            <SelectNative
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              aria-label="Filter by warehouse"
            >
              <option value="ALL">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </SelectNative>
          </div>
          <div className="sm:col-span-3">
            <SelectNative
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "recent" | "eta")}
              aria-label="Sort shipments"
            >
              <option value="recent">Newest First</option>
              <option value="eta">Expected Delivery Soonest</option>
            </SelectNative>
          </div>
        </div>
      </Card>

      {/* Spatial 3D Shipments Table */}
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200/70 bg-slate-100/75 text-xs font-semibold tracking-wider text-[#526075] uppercase dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400">
                <tr>
                  <th className="px-6 py-4">Shipment</th>
                  <th className="px-6 py-4">Corridor & Progress</th>
                  <th className="px-6 py-4">Driver</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Expected Delivery</th>
                  <th className="px-6 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/8">
                {filtered.map((s, idx) => {
                  const drv = drivers.find((d) => d.id === s.assignedDriverId);
                  const veh = vehicles.find((v) => v.id === s.assignedVehicleId);
                  const pct = Math.round(s.routeProgress * 100);
                  return (
                    <motion.tr
                      key={s.id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.025, 0.25) }}
                      onClick={() => router.push(`/admin/shipments/${s.id}`)}
                      className="group cursor-pointer transition-colors hover:bg-sky-500/[0.06] dark:hover:bg-sky-400/[0.08]"
                    >
                      <td className="px-6 py-4">
                        <div className="font-mono font-bold text-[#0F172A] group-hover:text-[#0071E3] dark:text-white dark:group-hover:text-sky-300">
                          {s.trackingId}
                        </div>
                        <div className="text-xs text-[#526075] dark:text-slate-400">
                          {s.orderId} • {s.customer.name}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-[#0F172A] dark:text-white">
                          {s.pickupLocation.city} → {s.deliveryLocation.city}
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#0071E3] to-[#38BDF8]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[11px] tabular-nums text-[#526075] dark:text-slate-400">
                            {pct}% • {s.parcelCategory}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {drv ? (
                          <div>
                            <div className="font-medium text-[#0F172A] dark:text-white">
                              {drv.fullName}
                            </div>
                            <div className="text-xs text-[#526075] dark:text-slate-400">
                              {veh?.registrationNumber ?? "No vehicle"}
                            </div>
                          </div>
                        ) : (
                          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-[#D97706] dark:text-[#FBBF24]">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <ShipmentStatusBadge status={s.status} />
                      </td>
                      <td className="px-6 py-4 text-sm tabular-nums text-[#526075] dark:text-slate-300">
                        {formatDateTime(s.revisedEtaAt ?? s.expectedDeliveryAt)}
                      </td>
                      <td
                        className="px-6 py-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          href={`/admin/shipments/${s.id}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-transparent px-3 py-1.5 text-xs font-semibold text-[#0071E3] transition group-hover:border-[#0071E3]/30 group-hover:bg-[#0071E3]/10 dark:text-[#38BDF8]"
                        >
                          Open <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </Link>
                      </td>
                    </motion.tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-12 text-center text-sm text-[#526075] dark:text-slate-400"
                    >
                      No shipments match your current search or stage filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ShipmentsPage() {
  return (
    <React.Suspense
      fallback={<div className="p-6 text-sm text-slate-400">Loading shipments...</div>}
    >
      <ShipmentsContent />
    </React.Suspense>
  );
}
