"use client";

import * as React from "react";
import { Download } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SelectNative } from "@/components/ui/input";
import { useMounted } from "@/hooks/useMounted";
import { exportRowsToCsv } from "@/lib/utils";
import { computeAnalyticsSnapshot } from "@/services/analyticsService";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function AnalyticsPage() {
  const mounted = useMounted();
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const challenges = useLogisticsStore((s) => s.challenges);
  const voiceCalls = useLogisticsStore((s) => s.voiceCalls);
  const notifications = useLogisticsStore((s) => s.notifications);
  const delayEvents = useLogisticsStore((s) => s.delayEvents);

  const [range, setRange] = React.useState<"7D" | "30D" | "6M">("7D");

  const snap = React.useMemo(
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

  if (!mounted) return null;

  const handleExport = () => {
    exportRowsToCsv("sarbajira-warehouse-analytics.csv", snap.warehouseStats);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101828] dark:text-white">
            Logistics Performance Analytics
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Metrics computed directly from live shipment, assignment, voice verification, and notification records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SelectNative
            value={range}
            onChange={(e) => setRange(e.target.value as "7D" | "30D" | "6M")}
            className="w-36"
          >
            <option value="7D">Last 7 Days</option>
            <option value="30D">Last 30 Days</option>
            <option value="6M">Last 6 Months</option>
          </SelectNative>
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>
      </div>

      {/* Top Efficiency Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-[#64748B]">On-Time Delivery %</span>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#059669]">
              {snap.onTimeDeliveryRate}%
            </p>
            <span className="text-[11px] text-[#64748B]">
              Delayed: {snap.delayedShipmentRate}%
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-[#64748B]">Avg Delivery Duration</span>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums">
              {snap.avgDeliveryDurationHours} hrs
            </p>
            <span className="text-[11px] text-[#64748B]">
              Warehouse dispatch → POD
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-[#64748B]">Fleet Utilization</span>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#2563EB]">
              {snap.vehicleUtilizationRate}%
            </p>
            <span className="text-[11px] text-[#64748B]">
              Driver utilization: {snap.driverUtilizationRate}%
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-[#64748B]">OTP / Voice / SMS Rates</span>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#059669]">
              {snap.otpSuccessRate}%
            </p>
            <span className="text-[11px] text-[#64748B]">
              Voice: {snap.voiceCallSuccessRate}% • SMS: {snap.smsDeliveryRate}%
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Daily Volume & Completions</CardTitle>
            <CardDescription>Registered vs delivered vs delayed shipments</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={snap.dailyVolume}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="total" name="Total" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="delivered" name="Delivered" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="delayed" name="Delayed" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {range === "6M"
                ? "Monthly Shipment Volume Trends"
                : "Weekly On-Time Delivery Trend"}
            </CardTitle>
            <CardDescription>Corridor reliability trajectory</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              {range === "6M" ? (
                <AreaChart data={snap.monthlyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="volume"
                    name="Monthly Shipments"
                    stroke="#2563EB"
                    fill="#2563EB"
                    fillOpacity={0.14}
                  />
                </AreaChart>
              ) : (
                <BarChart data={snap.weeklyPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                  <Tooltip />
                  <Bar dataKey="onTime" name="On-Time %" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="delayed" name="Delayed %" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Warehouse Dispatch Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Warehouse Dispatch Performance</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-slate-800 dark:bg-slate-900">
                <tr>
                  <th className="px-4 py-3">Warehouse Hub</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Total Shipments</th>
                  <th className="px-4 py-3">Pending Pickup</th>
                  <th className="px-4 py-3">In Corridor</th>
                  <th className="px-4 py-3">Delivered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {snap.warehouseStats.map((w) => (
                  <tr key={w.warehouseId}>
                    <td className="px-4 py-3 font-semibold">{w.warehouseName}</td>
                    <td className="px-4 py-3 text-[#64748B]">{w.city}</td>
                    <td className="px-4 py-3 font-bold tabular-nums">{w.total}</td>
                    <td className="px-4 py-3 tabular-nums">{w.pending}</td>
                    <td className="px-4 py-3 tabular-nums text-[#2563EB]">{w.dispatched}</td>
                    <td className="px-4 py-3 tabular-nums text-[#059669]">{w.delivered}</td>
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
