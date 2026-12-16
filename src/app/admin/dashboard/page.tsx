"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Plus,
} from "lucide-react";
import { DynamicLogisticsMap } from "@/components/maps/DynamicLogisticsMap";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { Skeleton } from "@/components/ui/skeleton";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { useMounted } from "@/hooks/useMounted";
import { formatRelativeMinutes, formatTimeOnly } from "@/lib/utils";
import { computeAnalyticsSnapshot } from "@/services/analyticsService";
import { calculateShipmentEta } from "@/services/etaService";
import { useLogisticsStore } from "@/stores/logisticsStore";

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export default function OverviewPage() {
  const mounted = useMounted();
  const router = useRouter();
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const session = useLogisticsStore((s) => s.session);
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const challenges = useLogisticsStore((s) => s.challenges);
  const voiceCalls = useLogisticsStore((s) => s.voiceCalls);
  const notifications = useLogisticsStore((s) => s.notifications);
  const delayEvents = useLogisticsStore((s) => s.delayEvents);
  const events = useLogisticsStore((s) => s.events);

  const analytics = React.useMemo(
    () =>
      computeAnalyticsSnapshot({
        shipments,
        drivers,
        vehicles,
        warehouses,
        challenges,
        voiceCalls,
        notifications,
        delayEvents,
      }),
    [
      shipments,
      drivers,
      vehicles,
      warehouses,
      challenges,
      voiceCalls,
      notifications,
      delayEvents,
    ]
  );

  if (!mounted) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-80" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-[480px] w-full rounded-2xl" />
      </div>
    );
  }

  const totalCount = shipments.length;
  const inTransitCount = shipments.filter((s) =>
    ["PICKUP_CONFIRMED", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(s.status)
  ).length;
  const deliveredCount = shipments.filter((s) => s.status === "DELIVERED").length;
  const delayedCount = shipments.filter(
    (s) => s.status === "DELAYED" || Boolean(s.delayReason)
  ).length;

  const summaryMetrics = [
    {
      label: "Total Shipments",
      value: totalCount,
      tab: "ALL",
      tone: "text-[#1D1D1F] dark:text-[#F5F5F7]",
      hint: "All registered deliveries",
    },
    {
      label: "In Transit",
      value: inTransitCount,
      tab: "IN_TRANSIT",
      tone: "text-[#0071E3] dark:text-[#409CFF]",
      hint: "Currently on the road",
    },
    {
      label: "Delivered",
      value: deliveredCount,
      tab: "DELIVERED",
      tone: "text-[#16865C] dark:text-[#34D399]",
      hint: "Completed deliveries",
    },
    {
      label: "Delayed",
      value: delayedCount,
      tab: "DELAYED",
      tone: "text-[#D97706] dark:text-[#FBBF24]",
      hint: "Behind expected schedule",
    },
  ];

  const activeShipments = shipments
    .filter((s) =>
      [
        "IN_TRANSIT",
        "OUT_FOR_DELIVERY",
        "DELAYED",
        "PICKUP_CONFIRMED",
        "DRIVER_REPLACEMENT_PENDING",
      ].includes(s.status)
    )
    .slice(0, 10);

  const attentionShipments = shipments
    .filter((s) =>
      [
        "DELAYED",
        "VERIFICATION_FAILED",
        "DRIVER_REPLACEMENT_PENDING",
        "OTP_VERIFICATION_PENDING",
        "AWAITING_ASSIGNMENT",
      ].includes(s.status)
    )
    .slice(0, 5);

  const firstName = session?.name?.split(" ")[0] || "Team";

  return (
    <div className="space-y-8">
      {/* Calm Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-bold leading-tight text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
            Here is what is happening with your shipments today.
          </p>
        </div>
        <Link href="/admin/shipments/create">
          <Button variant="primary" size="lg">
            <Plus className="h-4.5 w-4.5" /> New Shipment
          </Button>
        </Link>
      </div>

      {/* 4 Primary Clickable Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryMetrics.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={() => router.push(`/admin/shipments?tab=${m.tab}`)}
            className="group rounded-2xl border border-[#E5E5EA] bg-white p-6 text-left shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-all hover:border-[#0071E3]/40 hover:shadow-md dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:hover:border-[#409CFF]/40"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                {m.label}
              </span>
              <ArrowRight className="h-4 w-4 text-[#6E6E73] opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
            <p className={`mt-2 font-display text-[34px] font-bold leading-none tabular-nums ${m.tone}`}>
              {m.value}
            </p>
            <p className="mt-2.5 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              {m.hint}
            </p>
          </button>
        ))}
      </div>

      {/* Balanced 65% Map / 35% Active Shipments Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ErrorBoundary fallbackTitle="Map could not load">
            <DynamicLogisticsMap
              shipments={activeShipments.length > 0 ? activeShipments : shipments.slice(0, 12)}
              warehouses={warehouses}
              selectedShipmentId={selectedId}
              onSelectShipment={(id) => setSelectedId(id)}
              heightClass="h-[490px]"
              showLegend
              showBottomBar
              fitSelectedOnChange={false}
            />
          </ErrorBoundary>
        </div>

        <Card className="flex h-[490px] flex-col overflow-hidden lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle>Active Shipments</CardTitle>
            <Link
              href="/admin/live-tracking"
              className="text-sm font-medium text-[#0071E3] hover:underline dark:text-[#409CFF]"
            >
              View map
            </Link>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5 overflow-y-auto pt-0">
            {activeShipments.map((sh) => {
              const eta = calculateShipmentEta(sh);
              const isSelected = selectedId === sh.id;
              return (
                <div
                  key={sh.id}
                  onClick={() => setSelectedId(sh.id)}
                  className={`cursor-pointer rounded-xl p-3.5 transition-all ${
                    isSelected
                      ? "bg-[#0071E3]/8 ring-1 ring-[#0071E3] dark:bg-[#409CFF]/12 dark:ring-[#409CFF]"
                      : "bg-[#F5F5F7]/70 hover:bg-[#F5F5F7] dark:bg-[#23262B]/60 dark:hover:bg-[#23262B]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/admin/shipments/${sh.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-sm font-semibold text-[#1D1D1F] hover:text-[#0071E3] dark:text-[#F5F5F7] dark:hover:text-[#409CFF]"
                    >
                      {sh.trackingId}
                    </Link>
                    <ShipmentStatusBadge status={sh.status} />
                  </div>
                  <p className="mt-1.5 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                    {sh.pickupLocation.city} → {sh.deliveryLocation.city}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    <span className="tabular-nums">
                      Expected: {formatTimeOnly(sh.revisedEtaAt ?? eta.estimatedArrivalIso)}
                    </span>
                    <span className="tabular-nums font-medium">
                      {Math.round(sh.routeProgress * 100)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA] dark:bg-[#101114]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        sh.status === "DELAYED"
                          ? "bg-[#D97706]"
                          : "bg-[#0071E3] dark:bg-[#409CFF]"
                      }`}
                      style={{ width: `${Math.round(sh.routeProgress * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Calm Section: Activity + Needs Attention + Compact Performance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4.5 w-4.5 text-[#0071E3] dark:text-[#409CFF]" />
              Recent Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {events.slice(0, 4).map((evt) => (
              <Link
                key={evt.id}
                href={`/admin/shipments/${evt.shipmentId}`}
                className="block rounded-xl p-2.5 transition hover:bg-[#F5F5F7] dark:hover:bg-[#23262B]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {evt.title}
                  </span>
                  <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    {formatRelativeMinutes(evt.timestamp)}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  {evt.description}
                </p>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4.5 w-4.5 text-[#D97706]" />
              Requires Attention
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {attentionShipments.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#6E6E73]">
                All shipments are moving on schedule.
              </p>
            ) : (
              attentionShipments.map((sh) => (
                <Link
                  key={sh.id}
                  href={`/admin/shipments/${sh.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#F5F5F7]/70 p-3 transition hover:bg-[#F5F5F7] dark:bg-[#23262B]/60 dark:hover:bg-[#23262B]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {sh.trackingId}
                    </p>
                    <p className="truncate text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                      {sh.pickupLocation.city} → {sh.deliveryLocation.city}
                    </p>
                  </div>
                  <ShipmentStatusBadge status={sh.status} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-4.5 w-4.5 text-[#16865C] dark:text-[#34D399]" />
              Delivery Performance
            </CardTitle>
            <Link
              href="/admin/reports"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline dark:text-[#409CFF]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Reports
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#F5F5F7] p-3.5 dark:bg-[#23262B]">
                <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  On-Time Rate
                </span>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#16865C] dark:text-[#34D399]">
                  {analytics.onTimeDeliveryRate}%
                </p>
              </div>
              <div className="rounded-xl bg-[#F5F5F7] p-3.5 dark:bg-[#23262B]">
                <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Drivers Ready
                </span>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {analytics.kpis.availableDrivers}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              <span>Average delivery time: {analytics.avgDeliveryDurationHours} hrs</span>
              <Link
                href="/admin/analytics"
                className="font-medium text-[#0071E3] hover:underline dark:text-[#409CFF]"
              >
                Full summary →
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
