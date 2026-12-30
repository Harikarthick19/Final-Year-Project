"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Check, Clock, Lock, MapPin, Package } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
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
      <div className="relative min-h-screen">
        <SpatialBackdrop />
        <PublicHeader />
        <main className="mx-auto max-w-lg px-4 py-16 text-center">
          <Card className="p-8">
            <Package className="mx-auto h-10 w-10 text-[#526075]" />
            <h1 className="mt-4 font-display text-2xl font-bold">
              Shipment not found
            </h1>
            <p className="mt-2 text-sm text-[#526075] dark:text-[#94A3B8]">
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
    <div className="relative min-h-screen">
      <SpatialBackdrop />
      <PublicHeader />

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#526075] transition hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Track another parcel
        </Link>

        {/* 3D Luminous Hero Status Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="rounded-3xl bg-gradient-to-br from-[#0071E3]/30 via-white/70 to-emerald-400/25 p-[1px] shadow-[0_24px_60px_-20px_rgba(0,113,227,0.2)] dark:from-sky-400/35 dark:via-white/10 dark:to-emerald-400/25"
        >
          <Card className="rounded-[23px] border-0">
            <CardContent className="flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-sm font-bold text-[#0071E3] dark:text-[#38BDF8]">
                    {shipment.trackingId}
                  </span>
                  <ShipmentStatusBadge status={shipment.status} />
                </div>
                <h1 className="font-display text-[28px] font-bold leading-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-[32px]">
                  {getHeadlineForStatus(shipment.status)}
                </h1>
                <p className="text-base text-[#526075] dark:text-[#94A3B8]">
                  {shipment.pickupLocation.city} → {shipment.deliveryLocation.city}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/70 bg-slate-100/80 px-6 py-4 shadow-inner dark:border-white/10 dark:bg-white/[0.06]">
                <span className="block text-xs font-medium text-[#526075] dark:text-[#94A3B8]">
                  {shipment.status === "DELIVERED"
                    ? "Delivered"
                    : isDelayed
                    ? "Revised expected delivery"
                    : "Expected delivery"}
                </span>
                <span className="mt-1 block font-display text-2xl font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                  {shipment.status === "DELIVERED"
                    ? formatDateTime(shipment.deliveredAt)
                    : formatTimeOnly(expectedIso)}
                </span>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {isDelayed && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/90 p-4 text-sm text-[#D97706] shadow-sm backdrop-blur-md dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-[#FBBF24]"
          >
            <Clock className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">
                Your shipment is taking slightly longer than expected.
              </p>
              <p className="mt-0.5">
                Revised delivery time:{" "}
                <strong className="tabular-nums">{formatDateTime(expectedIso)}</strong>
              </p>
            </div>
          </motion.div>
        )}

        {/* Animated Visual Milestone Timeline */}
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
                      <motion.div
                        initial={{ scale: 0.85 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.3, delay: idx * 0.06 }}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-sm ${
                          completed
                            ? "bg-gradient-to-br from-[#16865C] to-[#10B981] text-white shadow-emerald-500/25"
                            : current
                            ? "bg-gradient-to-br from-[#0071E3] to-[#38BDF8] text-white ring-4 ring-[#0071E3]/20 shadow-sky-500/35"
                            : "bg-slate-200/80 text-[#526075] dark:bg-white/10 dark:text-[#94A3B8]"
                        }`}
                      >
                        {completed ? <Check className="h-4 w-4" /> : idx + 1}
                      </motion.div>
                      <span
                        className={`text-sm font-medium ${
                          completed || current
                            ? "text-[#0F172A] dark:text-[#F8FAFC]"
                            : "text-[#526075] dark:text-[#94A3B8]"
                        }`}
                      >
                        {st.label}
                      </span>
                    </div>
                    {idx < CUSTOMER_STAGES.length - 1 && (
                      <div className="hidden h-1 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10 md:block">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: idx < stageIdx ? "100%" : "0%" }}
                          transition={{ duration: 0.5, delay: idx * 0.08 }}
                          className="h-full rounded-full bg-gradient-to-r from-[#16865C] to-[#34D399]"
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* 3D Beveled Map + Summary */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-white/80 bg-white/75 p-2 shadow-[0_24px_60px_-18px_rgba(15,23,42,0.16)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#111726]/78 lg:col-span-8">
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
                <div className="rounded-xl border border-slate-200/70 bg-slate-100/75 p-3.5 dark:border-white/10 dark:bg-white/[0.05]">
                  <span className="flex items-center gap-1.5 text-xs text-[#526075] dark:text-[#94A3B8]">
                    <MapPin className="h-3.5 w-3.5 text-[#0071E3] dark:text-[#38BDF8]" />
                    Approximate location
                  </span>
                  <p className="mt-1 font-medium">{approxLocation}</p>
                </div>

                <div className="flex justify-between text-xs text-[#526075] dark:text-[#94A3B8]">
                  <span>Last updated</span>
                  <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatRelativeMinutes(
                      shipment.currentLocation?.updatedAt ?? shipment.updatedAt
                    )}
                  </span>
                </div>

                <div className="space-y-2.5 border-t border-slate-200/70 pt-3 dark:border-white/10">
                  {customerSafeHistory.map((evt) => (
                    <div key={evt.id} className="text-xs">
                      <p className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {evt.title}
                      </p>
                      <p className="text-[#526075] dark:text-[#94A3B8]">
                        {formatDateTime(evt.timestamp)}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-slate-200/70 bg-slate-100/75 p-3 text-xs text-[#526075] dark:border-white/10 dark:bg-white/[0.05] dark:text-[#94A3B8]">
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
