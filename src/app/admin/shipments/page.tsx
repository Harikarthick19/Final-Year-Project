"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Download,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, SelectNative } from "@/components/ui/input";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { useMounted } from "@/hooks/useMounted";
import { exportRowsToCsv, formatDateTime } from "@/lib/utils";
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

  const tabs: Array<{ id: StatusTab; label: string }> = [
    { id: "ALL", label: "All" },
    { id: "AWAITING_PICKUP", label: "Awaiting Pickup" },
    { id: "IN_TRANSIT", label: "In Transit" },
    { id: "DELIVERED", label: "Delivered" },
    { id: "DELAYED", label: "Delayed" },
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
          <h1 className="font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
            Shipments
          </h1>
          <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
            Manage and monitor all warehouse deliveries.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link href="/admin/warehouses">
            <Button variant="outline" size="default">
              <Building2 className="h-4 w-4" /> Warehouses
            </Button>
          </Link>
          <Button variant="outline" size="default" onClick={handleExport}>
            <Download className="h-4 w-4" /> Export
          </Button>
          <Link href="/admin/shipments/create">
            <Button variant="primary" size="default">
              <Plus className="h-4 w-4" /> New Shipment
            </Button>
          </Link>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E5EA] pb-3 dark:border-[#2A2D34]">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#101114]"
                  : "bg-white text-[#6E6E73] hover:text-[#1D1D1F] dark:bg-[#1A1C20] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7]"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  active
                    ? "bg-white/20 text-white dark:bg-black/15 dark:text-[#101114]"
                    : "bg-[#F5F5F7] text-[#1D1D1F] dark:bg-[#23262B] dark:text-[#F5F5F7]"
                }`}
              >
                {counts[t.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#6E6E73]" />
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

      {/* Clean 6-Column Table */}
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E5EA] bg-[#F5F5F7]/60 text-xs font-semibold uppercase tracking-wider text-[#6E6E73] dark:border-[#2A2D34] dark:bg-[#23262B]/60 dark:text-[#A1A1AA]">
                <tr>
                  <th className="px-6 py-3.5">Shipment</th>
                  <th className="px-6 py-3.5">Destination</th>
                  <th className="px-6 py-3.5">Driver</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Expected Delivery</th>
                  <th className="px-6 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5EA] dark:divide-[#2A2D34]">
                {filtered.map((s) => {
                  const drv = drivers.find((d) => d.id === s.assignedDriverId);
                  const veh = vehicles.find((v) => v.id === s.assignedVehicleId);
                  return (
                    <tr
                      key={s.id}
                      onClick={() => router.push(`/admin/shipments/${s.id}`)}
                      className="cursor-pointer transition-colors hover:bg-[#F5F5F7]/60 dark:hover:bg-[#23262B]/50"
                    >
                      <td className="px-6 py-4">
                        <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {s.trackingId}
                        </div>
                        <div className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                          {s.orderId} • {s.customer.name}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {s.pickupLocation.city} → {s.deliveryLocation.city}
                        </div>
                        <div className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                          {s.parcelCategory} • {s.parcelQuantity} units
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {drv ? (
                          <div>
                            <div className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                              {drv.fullName}
                            </div>
                            <div className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                              {veh?.registrationNumber ?? "No vehicle"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-[#D97706]">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <ShipmentStatusBadge status={s.status} />
                      </td>
                      <td className="px-6 py-4 text-sm tabular-nums text-[#6E6E73] dark:text-[#A1A1AA]">
                        {formatDateTime(s.revisedEtaAt ?? s.expectedDeliveryAt)}
                      </td>
                      <td
                        className="px-6 py-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          href={`/admin/shipments/${s.id}`}
                          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium text-[#0071E3] hover:bg-[#0071E3]/10 dark:text-[#409CFF]"
                        >
                          Open <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-12 text-center text-sm text-[#6E6E73] dark:text-[#A1A1AA]"
                    >
                      No shipments match your current search or tab filter.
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
    <React.Suspense fallback={<div className="p-6 text-sm text-[#6E6E73]">Loading shipments...</div>}>
      <ShipmentsContent />
    </React.Suspense>
  );
}
