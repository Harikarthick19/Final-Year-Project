"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, MapPin, Phone } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function WarehousesPage() {
  const mounted = useMounted();
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const [selectedWhId, setSelectedWhId] = React.useState<string>("ALL");

  if (!mounted) return null;

  const availableDriversCount = drivers.filter(
    (d) => d.active && d.availability === "AVAILABLE"
  ).length;
  const availableVehiclesCount = vehicles.filter(
    (v) => v.availability === "AVAILABLE"
  ).length;

  const filteredShipments =
    selectedWhId === "ALL"
      ? shipments.slice(0, 15)
      : shipments.filter((s) => s.warehouseId === selectedWhId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#101828] dark:text-white">
          Warehouse Dispatch Hubs
        </h1>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Regional Tamil Nadu dispatch centres, pending/dispatched shipment queues, and fleet readiness.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {warehouses.map((wh) => {
          const whShipments = shipments.filter((s) => s.warehouseId === wh.id);
          const pending = whShipments.filter((s) =>
            [
              "CREATED",
              "AWAITING_ASSIGNMENT",
              "DRIVER_ASSIGNED",
              "OTP_VERIFICATION_PENDING",
            ].includes(s.status)
          ).length;
          const dispatched = whShipments.filter((s) =>
            [
              "PICKUP_CONFIRMED",
              "IN_TRANSIT",
              "OUT_FOR_DELIVERY",
              "DELAYED",
            ].includes(s.status)
          ).length;

          const activeCard = selectedWhId === wh.id;
          return (
            <Card
              key={wh.id}
              onClick={() =>
                setSelectedWhId(activeCard ? "ALL" : wh.id)
              }
              className={`cursor-pointer transition ${
                activeCard
                  ? "border-[#2563EB] ring-1 ring-[#2563EB]"
                  : "hover:border-slate-300"
              }`}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono text-[11px] font-semibold text-[#2563EB]">
                      {wh.id} ({wh.code})
                    </span>
                    <CardTitle className="mt-0.5 text-base">{wh.name}</CardTitle>
                  </div>
                  <Building2 className="h-5 w-5 text-[#101828] dark:text-slate-300" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <p className="flex items-start gap-1.5 text-[#64748B]">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{wh.address}</span>
                </p>
                <p className="flex items-center gap-1.5 text-[#64748B]">
                  <Phone className="h-3.5 w-3.5" />
                  <span>
                    {wh.contactName} • {wh.contactPhone}
                  </span>
                </p>

                <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900">
                    <span className="block text-[10px] text-[#64748B]">Pending</span>
                    <span className="font-bold tabular-nums">{pending}</span>
                  </div>
                  <div className="rounded-lg bg-blue-50 p-2 dark:bg-blue-950/30">
                    <span className="block text-[10px] text-[#64748B]">Dispatched</span>
                    <span className="font-bold tabular-nums text-[#2563EB]">
                      {dispatched}
                    </span>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-950/30">
                    <span className="block text-[10px] text-[#64748B]">Drivers</span>
                    <span className="font-bold tabular-nums text-[#059669]">
                      {Math.max(1, Math.round(availableDriversCount / 3))}
                    </span>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900">
                    <span className="block text-[10px] text-[#64748B]">Vehicles</span>
                    <span className="font-bold tabular-nums">
                      {Math.max(1, Math.round(availableVehiclesCount / 3))}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-sm">
            {selectedWhId === "ALL"
              ? "Recent Warehouse Dispatches (All Hubs)"
              : `Dispatch Queue — ${
                  warehouses.find((w) => w.id === selectedWhId)?.name
                }`}
          </CardTitle>
          {selectedWhId !== "ALL" && (
            <button
              type="button"
              onClick={() => setSelectedWhId("ALL")}
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              Show all hubs
            </button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-slate-800 dark:bg-slate-900">
                <tr>
                  <th className="px-4 py-3">Tracking ID</th>
                  <th className="px-4 py-3">Destination</th>
                  <th className="px-4 py-3">Parcel</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Dispatch Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {filteredShipments.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-mono font-bold">
                      <Link
                        href={`/admin/shipments/${s.id}`}
                        className="text-[#2563EB] hover:underline"
                      >
                        {s.trackingId}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{s.deliveryLocation.city}</td>
                    <td className="px-4 py-3 text-[#64748B]">
                      {s.parcelCategory} ({s.parcelWeightKg} kg)
                    </td>
                    <td className="px-4 py-3">
                      <ShipmentStatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[#64748B]">
                      {formatDateTime(s.scheduledDispatchAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
