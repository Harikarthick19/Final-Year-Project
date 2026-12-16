"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, Clock, Lock, MapPin, Package } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { DynamicLogisticsMap } from "@/components/maps/DynamicLogisticsMap";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { useMounted } from "@/hooks/useMounted";
import {
  formatDateTime,
  formatRelativeMinutes,
  formatTimeOnly,
} from "@/lib/utils";
import { calculateShipmentEta } from "@/services/etaService";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { ShipmentStatus } from "@/types/logistics";

const CUSTOMER_STAGES = [
  { key: "CREATED", label: "Order Registered" },
  { key: "COLLECTED", label: "Collected from Warehouse" },
  { key: "IN_TRANSIT", label: "In Transit" },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { key: "DELIVERED", label: "Delivered" },
] as const;

function getCustomerStageIndex(status: ShipmentStatus): number {
  switch (status) {
    case "CREATED":
    case "AWAITING_ASSIGNMENT":
    case "DRIVER_ASSIGNED":
    case "OTP_VERIFICATION_PENDING":
    case "VERIFICATION_FAILED":
      return 0;
    case "PICKUP_CONFIRMED":
      return 1;
    case "IN_TRANSIT":
    case "DELAYED":
    case "DRIVER_REPLACEMENT_PENDING":
    case "TRACKING_UNAVAILABLE":
      return 2;
    case "OUT_FOR_DELIVERY":
    case "DELIVERY_FAILED":
      return 3;
    case "DELIVERED":
      return 4;
    default:
      return 0;
  }
}

function getHeadlineForStatus(status: ShipmentStatus): string {
  switch (status) {
    case "DELIVERED":
      return "Your shipment has been delivered.";
    case "OUT_FOR_DELIVERY":
      return "Your shipment is out for delivery.";
    case "IN_TRANSIT":
    case "DRIVER_REPLACEMENT_PENDING":
      return "Your shipment is on the way.";
    case "DELAYED":
      return "Your shipment is on the way.";
    case "PICKUP_CONFIRMED":
      return "Your shipment has been collected.";
    default:
      return "Your shipment is being prepared.";
  }
}

export default function CustomerTrackingResultPage() {
  const mounted = useMounted();
  const params = useParams<{ trackingId: string }>();
  const rawQuery = decodeURIComponent(params.trackingId || "").trim();

  const shipments = useLogisticsStore((s) => s.shipments);
  const events = useLogisticsStore((s) => s.events);

  if (!mounted) return null;

  const shipment = shipments.find(
    (s) =>
      s.trackingId.toLowerCase() === rawQuery.toLowerCase() ||
      s.orderId.toLowerCase() === rawQuery.toLowerCase()
  );

  if (!shipment) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#101114]">
        <PublicHeader />
        <main className="mx-auto max-w-lg px-4 py-16 text-center">
          <Card className="p-8">
            <Package className="mx-auto h-10 w-10 text-[#6E6E73]" />
            <h1 className="mt-4 font-display text-2xl font-bold">
              Shipment not found
            </h1>
            <p className="mt-2 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              We could not find a parcel matching <strong>{rawQuery}</strong>.
            </p>
            <Link href="/track" className="mt-6 inline-block">
              <Button variant="primary">Try Another ID</Button>
            </Link>
          </Card>
        </main>
      </div>
    );
  }

  const eta = calculateShipmentEta(shipment);
  const expectedIso = shipment.revisedEtaAt ?? eta.estimatedArrivalIso;
  const stageIdx = getCustomerStageIndex(shipment.status);
  const isDelayed = shipment.status === "DELAYED" || Boolean(shipment.delayReason);

  const approxLocation =
    shipment.status === "DELIVERED"
      ? `Delivered in ${shipment.deliveryLocation.city}`
      : shipment.routeProgress > 0.75
      ? `Approaching ${shipment.deliveryLocation.city}`
      : shipment.routeProgress > 0.05
      ? `En route from ${shipment.pickupLocation.city} to ${shipment.deliveryLocation.city}`
      : `At ${shipment.pickupLocation.city} warehouse`;

  const customerSafeHistory = events
    .filter(
      (e) =>
        e.shipmentId === shipment.id &&
        [
          "SHIPMENT_CREATED",
          "IN_TRANSIT",
          "OUT_FOR_DELIVERY",
          "DELAY_DETECTED",
          "DELIVERED",
        ].includes(e.type)
    )
    .slice(0, 6);

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#101114]">
      <PublicHeader />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7]"
        >
          <ArrowLeft className="h-4 w-4" /> Track another parcel
        </Link>

        {/* Hero Status Card — Most Important Info First */}
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-semibold text-[#0071E3] dark:text-[#409CFF]">
                  {shipment.trackingId}
                </span>
                <ShipmentStatusBadge status={shipment.status} />
              </div>
              <h1 className="font-display text-[28px] font-bold leading-tight text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
                {getHeadlineForStatus(shipment.status)}
              </h1>
              <p className="text-base text-[#6E6E73] dark:text-[#A1A1AA]">
                {shipment.pickupLocation.city} → {shipment.deliveryLocation.city}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F5F7] px-6 py-4 dark:bg-[#23262B]">
              <span className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                {shipment.status === "DELIVERED"
                  ? "Delivered"
                  : isDelayed
                  ? "Revised expected delivery"
                  : "Expected delivery"}
              </span>
              <span className="mt-1 block font-display text-2xl font-bold tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                {shipment.status === "DELIVERED"
                  ? formatDateTime(shipment.deliveredAt)
                  : formatTimeOnly(expectedIso)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Simple Delay Message */}
        {isDelayed && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-[#D97706] dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-[#FBBF24]">
            <Clock className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">
                Your shipment is taking slightly longer than expected.
              </p>
              <p className="mt-0.5">
                Revised delivery time: <strong className="tabular-nums">{formatDateTime(expectedIso)}</strong>
              </p>
            </div>
          </div>
        )}

        {/* Visual Timeline */}
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              {CUSTOMER_STAGES.map((st, idx) => {
                const completed =
                  idx < stageIdx || shipment.status === "DELIVERED";
                const current =
                  idx === stageIdx && shipment.status !== "DELIVERED";
                return (
                  <React.Fragment key={st.key}>
                    <div className="flex items-center gap-3 md:flex-col md:items-start md:gap-2">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          completed
                            ? "bg-[#16865C] text-white dark:bg-[#34D399] dark:text-[#101114]"
                            : current
                            ? "bg-[#0071E3] text-white ring-4 ring-[#0071E3]/20 dark:bg-[#409CFF] dark:text-[#101114]"
                            : "bg-[#E5E5EA] text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA]"
                        }`}
                      >
                        {completed ? <Check className="h-4 w-4" /> : idx + 1}
                      </div>
                      <span
                        className={`text-sm font-medium ${
                          completed || current
                            ? "text-[#1D1D1F] dark:text-[#F5F5F7]"
                            : "text-[#6E6E73] dark:text-[#A1A1AA]"
                        }`}
                      >
                        {st.label}
                      </span>
                    </div>
                    {idx < CUSTOMER_STAGES.length - 1 && (
                      <div
                        className={`hidden h-0.5 flex-1 md:block ${
                          idx < stageIdx
                            ? "bg-[#16865C] dark:bg-[#34D399]"
                            : "bg-[#E5E5EA] dark:bg-[#2A2D34]"
                        }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Map + Summary */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <DynamicLogisticsMap
              shipments={[shipment]}
              selectedShipmentId={shipment.id}
              customerView
              heightClass="h-[400px]"
              showBottomBar
            />
          </div>

          <div className="space-y-4 lg:col-span-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Delivery Updates</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="rounded-xl bg-[#F5F5F7] p-3.5 dark:bg-[#23262B]">
                  <span className="flex items-center gap-1.5 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    <MapPin className="h-3.5 w-3.5 text-[#0071E3]" />
                    Approximate location
                  </span>
                  <p className="mt-1 font-medium">{approxLocation}</p>
                </div>

                <div className="flex justify-between text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  <span>Last updated</span>
                  <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {formatRelativeMinutes(
                      shipment.currentLocation?.updatedAt ?? shipment.updatedAt
                    )}
                  </span>
                </div>

                <div className="space-y-2.5 border-t border-[#E5E5EA] pt-3 dark:border-[#2A2D34]">
                  {customerSafeHistory.map((evt) => (
                    <div key={evt.id} className="text-xs">
                      <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {evt.title}
                      </p>
                      <p className="text-[#6E6E73] dark:text-[#A1A1AA]">
                        {formatDateTime(evt.timestamp)}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex items-start gap-2 rounded-xl bg-[#F5F5F7] p-3 text-xs text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA]">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>Driver contact details are kept private for safety.</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
