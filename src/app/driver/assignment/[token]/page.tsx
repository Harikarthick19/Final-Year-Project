"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { FileText, KeyRound, MapPin, Navigation, Package, Truck } from "lucide-react";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { BRAND_CONFIG } from "@/config/brand";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function DriverAssignmentMobilePage() {
  const mounted = useMounted();
  const params = useParams<{ token: string }>();
  const token = params.token;

  const assignments = useLogisticsStore((s) => s.assignments);
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);

  if (!mounted) return null;

  const assignment = assignments.find((a) => a.trackingToken === token);
  const shipment = assignment
    ? shipments.find((s) => s.id === assignment.shipmentId)
    : undefined;
  const driver = assignment
    ? drivers.find((d) => d.id === assignment.driverId)
    : undefined;
  const vehicle = assignment
    ? vehicles.find((v) => v.id === assignment.vehicleId)
    : undefined;

  if (!assignment || !shipment) {
    return (
      <div className="relative min-h-screen p-6 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
        <SpatialBackdrop />
        Assignment link not found or expired.
      </div>
    );
  }

  return (
    <div className="relative min-h-screen px-4 py-6">
      <SpatialBackdrop />
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] text-white shadow-md">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-base font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {BRAND_CONFIG.productName}
            </p>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              Shipment Assignment
            </p>
          </div>
        </div>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#0071E3] dark:text-[#409CFF]">
                {shipment.trackingId}
              </span>
              <ShipmentStatusBadge status={shipment.status} />
            </div>
            <CardTitle className="text-xl">
              Assigned to {driver?.fullName}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-3 rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3]" />
                <div>
                  <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    Pickup Warehouse
                  </span>
                  <p className="font-medium">{shipment.pickupLocation.address}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#16865C]" />
                <div>
                  <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    Delivery Destination
                  </span>
                  <p className="font-medium">{shipment.deliveryLocation.address}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#E5E5EA] p-3 dark:border-[#2A2D34]">
                <span className="flex items-center gap-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  <Truck className="h-3.5 w-3.5" /> Vehicle
                </span>
                <p className="mt-1 font-semibold">{vehicle?.registrationNumber}</p>
              </div>
              <div className="rounded-xl border border-[#E5E5EA] p-3 dark:border-[#2A2D34]">
                <span className="flex items-center gap-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  <Package className="h-3.5 w-3.5" /> Cargo
                </span>
                <p className="mt-1 font-semibold">
                  {shipment.parcelQuantity} units ({shipment.parcelWeightKg} kg)
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E5EA] p-3.5 dark:border-[#2A2D34]">
              <span className="flex items-center gap-1.5 font-medium">
                <FileText className="h-4 w-4 text-[#0071E3]" /> Delivery Notes
              </span>
              <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                {shipment.specialInstructions}
              </p>
              <p className="mt-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Expected delivery: {formatDateTime(shipment.expectedDeliveryAt)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Link href={`/driver/verify/${token}`}>
                <Button variant="outline" size="lg" className="w-full">
                  <KeyRound className="h-4 w-4" /> Verify OTP
                </Button>
              </Link>
              <Link href={`/driver/tracking/${token}`}>
                <Button variant="primary" size="lg" className="w-full">
                  <Navigation className="h-4 w-4" /> Tracking
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
