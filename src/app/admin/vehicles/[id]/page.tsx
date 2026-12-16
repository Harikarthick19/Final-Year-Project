"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ShieldCheck, Truck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectNative } from "@/components/ui/input";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { MaintenanceStatus } from "@/types/logistics";

export default function VehicleDetailPage() {
  const mounted = useMounted();
  const params = useParams<{ id: string }>();
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const drivers = useLogisticsStore((s) => s.drivers);
  const shipments = useLogisticsStore((s) => s.shipments);
  const assignments = useLogisticsStore((s) => s.assignments);
  const updateVehicle = useLogisticsStore((s) => s.updateVehicle);

  const vehicle = vehicles.find((v) => v.id === params.id);
  if (!mounted) return null;

  if (!vehicle) {
    return (
      <div className="space-y-4">
        <Link href="/admin/vehicles" className="text-xs text-[#2563EB] hover:underline">
          ← Back to Vehicles
        </Link>
        <Card>
          <CardContent className="p-8 text-center text-sm text-[#64748B]">
            Vehicle not found.
          </CardContent>
        </Card>
      </div>
    );
  }

  const history = assignments.filter((a) => a.vehicleId === vehicle.id);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/vehicles"
          className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#101828]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Vehicles
        </Link>
        <h1 className="mt-1 flex items-center gap-2 font-mono text-2xl font-bold text-[#101828] dark:text-white">
          <Truck className="h-5 w-5 text-[#2563EB]" />
          {vehicle.registrationNumber}
        </h1>
        <p className="text-xs text-[#64748B]">
          {vehicle.id} • {vehicle.vehicleType} • {vehicle.capacityKg.toLocaleString()} kg capacity
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Compliance & Maintenance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block text-[#64748B]">Maintenance Status</label>
              <SelectNative
                value={vehicle.maintenanceStatus}
                onChange={(e) => {
                  const next = e.target.value as MaintenanceStatus;
                  updateVehicle(vehicle.id, {
                    maintenanceStatus: next,
                    availability:
                      next === "UNDER_MAINTENANCE"
                        ? "MAINTENANCE"
                        : vehicle.currentShipmentId
                        ? "IN_USE"
                        : "AVAILABLE",
                  });
                }}
              >
                <option value="OPERATIONAL">Operational</option>
                <option value="SCHEDULED_SERVICE">Scheduled Service</option>
                <option value="UNDER_MAINTENANCE">Under Maintenance</option>
              </SelectNative>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                Registration Docs: {vehicle.registrationDocStatus}
              </div>
              <p className="mt-1 text-[#64748B]">
                Insurance Expiry: {vehicle.insuranceExpiry}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Vehicle Assignment History ({history.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {history.map((a) => {
              const sh = shipments.find((s) => s.id === a.shipmentId);
              const drv = drivers.find((d) => d.id === a.driverId);
              return (
                <div
                  key={a.id}
                  className="rounded-lg border border-[#E2E8F0] p-2.5 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/admin/shipments/${a.shipmentId}`}
                      className="font-mono font-semibold text-[#2563EB] hover:underline"
                    >
                      {sh?.trackingId ?? a.shipmentId}
                    </Link>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-slate-800">
                      {a.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Driver: {drv?.fullName ?? a.driverId} • {formatDateTime(a.assignedAt)}
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
