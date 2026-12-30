"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  MapPin,
  Navigation,
  Package,
  Plus,
  Radio,
} from "lucide-react";
import { DynamicLogisticsMap } from "@/components/maps/DynamicLogisticsMap";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { Skeleton } from "@/components/ui/skeleton";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { Tilt3D } from "@/components/ui/tilt-3d";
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
        <Skeleton className="h-44 w-full rounded-3xl" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-[500px] w-full rounded-3xl" />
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
      icon: Package,
      tone: "text-[#0F172A] dark:text-white",
      iconBg: "from-slate-600 to-slate-800 dark:from-slate-600 dark:to-slate-700",
      spotlight: "rgba(148, 163, 184, 0.18)",
      bar: "from-slate-400 to-slate-200",
      pct: 100,
      hint: "Registered across all hubs",
    },
    {
      label: "In Transit",
      value: inTransitCount,
      tab: "IN_TRANSIT",
      icon: Navigation,
      tone: "text-[#0071E3] dark:text-[#38BDF8]",
      iconBg: "from-[#0071E3] to-[#38BDF8]",
      spotlight: "rgba(56, 189, 248, 0.24)",
      bar: "from-[#0071E3] to-[#38BDF8]",
      pct: totalCount ? Math.round((inTransitCount / totalCount) * 100) : 0,
      hint: "Active corridor telemetry",
    },
    {
      label: "Delivered",
      value: deliveredCount,
      tab: "DELIVERED",
      icon: CheckCircle2,
      tone: "text-[#16865C] dark:text-[#34D399]",
      iconBg: "from-[#16865C] to-[#34D399]",
      spotlight: "rgba(52, 211, 153, 0.22)",
      bar: "from-[#16865C] to-[#34D399]",
      pct: totalCount ? Math.round((deliveredCount / totalCount) * 100) : 0,
      hint: "Completed & verified",
    },
    {
      label: "Delayed",
      value: delayedCount,
      tab: "DELAYED",
      icon: AlertTriangle,
      tone: "text-[#D97706] dark:text-[#FBBF24]",
      iconBg: "from-[#D97706] to-[#FBBF24]",
      spotlight: "rgba(251, 191, 36, 0.22)",
      bar: "from-[#D97706] to-[#FBBF24]",
      pct: totalCount ? Math.round((delayedCount / totalCount) * 100) : 0,
      hint: "Revised ETA active",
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
  const slaPct = Math.min(100, Math.max(0, analytics.onTimeDeliveryRate));
  const ringCircumference = 2 * Math.PI * 34;
  const ringDashOffset = ringCircumference * (1 - slaPct / 100);

  return (
    <div className="space-y-7">
      {/* Master 3D Spatial Command Hero */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="rounded-3xl bg-gradient-to-br from-[#0071E3]/40 via-white/30 to-emerald-400/35 p-[1px] shadow-[0_28px_70px_-20px_rgba(0,113,227,0.3)] dark:from-sky-400/40 dark:via-white/10 dark:to-emerald-400/35"
      >
        <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-[23px] bg-white/86 p-6 backdrop-blur-2xl dark:bg-[#0B101D]/88 sm:p-8 lg:flex-row lg:items-center">
          <div className="relative z-10 max-w-xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/12 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#0071E3] uppercase dark:text-sky-300">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              Operations Control Centre • Live Sync
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white sm:text-4xl">
              {getGreeting()},{" "}
              <span className="bg-gradient-to-r from-[#0071E3] via-[#0EA5E9] to-emerald-400 bg-clip-text text-transparent">
                {firstName}
              </span>
            </h1>
            <p className="text-sm leading-relaxed text-[#526075] dark:text-slate-300 sm:text-base">
              Real-time corridor telemetry across {warehouses.length} hubs, {analytics.kpis.activeVehicles} active vehicles, and live driver OTP verifications.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Link href="/admin/shipments/create">
                <Button variant="primary" size="default">
                  <Plus className="h-4 w-4" /> Dispatch Shipment
                </Button>
              </Link>
              <Link href="/admin/live-tracking">
                <Button variant="outline" size="default">
                  <MapPin className="h-4 w-4" /> Live Radar
                </Button>
              </Link>
              <Link href="/admin/analytics">
                <Button variant="ghost" size="default">
                  <BarChart3 className="h-4 w-4" /> Analytics
                </Button>
              </Link>
            </div>
          </div>

          {/* Right: Animated SLA Gauge */}
          <div className="relative z-10 flex flex-wrap items-center gap-6 sm:flex-nowrap">
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white/75 px-5 py-4 shadow-lg backdrop-blur-xl dark:border-white/12 dark:bg-white/[0.05]">
              <div className="relative flex h-20 w-20 items-center justify-center">
                <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                  <circle
                    cx="40"
                    cy="40"
                    r="34"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    className="text-slate-200/80 dark:text-white/10"
                  />
                  <motion.circle
                    cx="40"
                    cy="40"
                    r="34"
                    fill="none"
                    stroke="url(#slaGrad)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    initial={{ strokeDashoffset: ringCircumference }}
                    animate={{ strokeDashoffset: ringDashOffset }}
                    transition={{ duration: 1.1, ease: "easeOut" }}
                  />
                  <defs>
                    <linearGradient id="slaGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#0EA5E9" />
                      <stop offset="100%" stopColor="#34D399" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="absolute font-display text-lg font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                  {slaPct}%
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="font-semibold text-[#0F172A] dark:text-white">
                  On-Time SLA
                </div>
                <div className="text-[#526075] dark:text-slate-300">
                  <span className="font-bold text-emerald-500 tabular-nums">
                    {analytics.kpis.availableDrivers}
                  </span>{" "}
                  Drivers Ready
                </div>
                <div className="text-[#526075] dark:text-slate-300">
                  <span className="font-bold text-sky-400 tabular-nums">
                    {analytics.kpis.pendingOtpVerifications}
                  </span>{" "}
                  Pending OTPs
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* 4 Interactive 3D Perspective KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryMetrics.map((m, idx) => {
          const Icon = m.icon;
          return (
            <motion.div
              key={m.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: idx * 0.06 }}
            >
              <Tilt3D
                maxTilt={9}
                spotlightColor={m.spotlight}
                onClick={() => router.push(`/admin/shipments?tab=${m.tab}`)}
                className="rounded-2xl border border-white/80 bg-white/84 p-5 shadow-[0_18px_40px_-16px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl transition-colors hover:border-[#0071E3]/45 dark:border-white/12 dark:bg-[#0F1626]/86 dark:shadow-[0_24px_54px_-18px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] dark:hover:border-sky-400/45"
              >
                <div
                  style={{ transform: "translateZ(22px)" }}
                  className="flex items-start justify-between"
                >
                  <div>
                    <span className="text-xs font-semibold tracking-wide text-[#526075] uppercase dark:text-slate-400">
                      {m.label}
                    </span>
                    <p
                      className={`mt-2 font-display text-4xl font-extrabold leading-none tabular-nums ${m.tone}`}
                    >
                      {m.value}
                    </p>
                  </div>
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg ${m.iconBg}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                </div>

                <div style={{ transform: "translateZ(16px)" }} className="mt-4">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(12, m.pct)}%` }}
                      transition={{ duration: 0.7, delay: 0.15 + idx * 0.06 }}
                      className={`h-full rounded-full bg-gradient-to-r ${m.bar}`}
                    />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-[#526075] dark:text-slate-400">
                    <span>{m.hint}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 group-hover:text-sky-400" />
                  </div>
                </div>
              </Tilt3D>
            </motion.div>
          );
        })}
      </div>

      {/* 3D Beveled HUD Map + Animated Active Shipments Stream */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-white/80 bg-white/78 p-2.5 shadow-[0_26px_64px_-20px_rgba(15,23,42,0.18)] backdrop-blur-2xl dark:border-white/12 dark:bg-[#0F1626]/82 dark:shadow-[0_30px_76px_-22px_rgba(0,0,0,0.8)] lg:col-span-8">
          <div className="mb-2 flex items-center justify-between px-2 pt-1 text-xs">
            <span className="flex items-center gap-2 font-semibold text-[#0F172A] dark:text-white">
              <Activity className="h-4 w-4 text-[#0071E3] dark:text-[#38BDF8]" />
              Live Corridor Radar
            </span>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
              {activeShipments.length} ACTIVE UNITS
            </span>
          </div>
          <ErrorBoundary fallbackTitle="Map could not load">
            <DynamicLogisticsMap
              shipments={activeShipments.length > 0 ? activeShipments : shipments.slice(0, 12)}
              warehouses={warehouses}
              selectedShipmentId={selectedId}
              onSelectShipment={(id) => setSelectedId(id)}
              heightClass="h-[464px]"
              showLegend
              showBottomBar
              fitSelectedOnChange={false}
            />
          </ErrorBoundary>
        </div>

        <Card className="flex h-[518px] flex-col overflow-hidden lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle>Active Fleet Stream</CardTitle>
            <Link
              href="/admin/live-tracking"
              className="text-xs font-semibold text-[#0071E3] hover:underline dark:text-[#38BDF8]"
            >
              Full radar →
            </Link>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5 overflow-y-auto pt-0">
            {activeShipments.map((sh, i) => {
              const eta = calculateShipmentEta(sh);
              const isSelected = selectedId === sh.id;
              const pct = Math.round(sh.routeProgress * 100);
              return (
                <motion.div
                  key={sh.id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.03 }}
                  onClick={() => setSelectedId(sh.id)}
                  className={`cursor-pointer rounded-2xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5 ${
                    isSelected
                      ? "border-[#0071E3]/60 bg-[#0071E3]/12 shadow-[0_10px_26px_-10px_rgba(14,165,233,0.45)] dark:border-sky-400/60 dark:bg-sky-500/18"
                      : "border-slate-200/60 bg-slate-100/65 hover:border-sky-400/30 hover:bg-white dark:border-white/8 dark:bg-white/[0.04] dark:hover:border-sky-400/30 dark:hover:bg-white/[0.08]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/admin/shipments/${sh.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-mono text-sm font-bold text-[#0F172A] hover:text-[#0071E3] dark:text-white dark:hover:text-[#38BDF8]"
                    >
                      {sh.trackingId}
                    </Link>
                    <ShipmentStatusBadge status={sh.status} />
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-[#526075] dark:text-slate-300">
                    {sh.pickupLocation.city} → {sh.deliveryLocation.city}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#526075] dark:text-slate-400">
                    <span className="tabular-nums">
                      ETA: {formatTimeOnly(sh.revisedEtaAt ?? eta.estimatedArrivalIso)}
                    </span>
                    <span className="tabular-nums font-bold text-[#0F172A] dark:text-white">
                      {pct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-white/10">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.5 }}
                      className={`h-full rounded-full ${
                        sh.status === "DELAYED"
                          ? "bg-gradient-to-r from-[#D97706] to-[#FBBF24]"
                          : "bg-gradient-to-r from-[#0071E3] to-[#38BDF8]"
                      }`}
                    />
                  </div>
                </motion.div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Bottom 3-Column Spatial Telemetry Matrix */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4.5 w-4.5 text-[#0071E3] dark:text-[#38BDF8]" />
              Recent Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {events.slice(0, 4).map((evt) => (
              <Link
                key={evt.id}
                href={`/admin/shipments/${evt.shipmentId}`}
                className="flex items-start gap-3 rounded-xl border border-transparent p-2.5 transition hover:border-slate-200/70 hover:bg-slate-100/70 dark:hover:border-white/10 dark:hover:bg-white/[0.05]"
              >
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sky-400 shadow-[0_0_8px_#38BDF8]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-[#0F172A] dark:text-white">
                      {evt.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-[#526075] dark:text-slate-400">
                      {formatRelativeMinutes(evt.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-[#526075] dark:text-slate-400">
                    {evt.description}
                  </p>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4.5 w-4.5 text-[#D97706]" />
              Requires Attention
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {attentionShipments.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#526075] dark:text-slate-400">
                All shipments are moving on schedule.
              </p>
            ) : (
              attentionShipments.map((sh) => (
                <Link
                  key={sh.id}
                  href={`/admin/shipments/${sh.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/60 bg-slate-100/65 p-3 transition hover:-translate-y-0.5 hover:border-amber-400/40 dark:border-white/8 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-[#0F172A] dark:text-white">
                      {sh.trackingId}
                    </p>
                    <p className="truncate text-xs text-[#526075] dark:text-slate-400">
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
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="h-4.5 w-4.5 text-[#16865C] dark:text-[#34D399]" />
              Delivery Performance
            </CardTitle>
            <Link
              href="/admin/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline dark:text-[#38BDF8]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Reports
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-200/60 bg-slate-100/75 p-4 dark:border-white/10 dark:bg-white/[0.05]">
                <span className="text-xs text-[#526075] dark:text-slate-400">
                  On-Time Rate
                </span>
                <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-[#16865C] dark:text-[#34D399]">
                  {analytics.onTimeDeliveryRate}%
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/60 bg-slate-100/75 p-4 dark:border-white/10 dark:bg-white/[0.05]">
                <span className="text-xs text-[#526075] dark:text-slate-400">
                  Drivers Ready
                </span>
                <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                  {analytics.kpis.availableDrivers}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-[#526075] dark:text-slate-400">
              <span>Average delivery time: {analytics.avgDeliveryDurationHours} hrs</span>
              <Link
                href="/admin/analytics"
                className="font-semibold text-[#0071E3] hover:underline dark:text-[#38BDF8]"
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
