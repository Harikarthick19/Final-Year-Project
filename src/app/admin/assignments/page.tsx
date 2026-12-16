"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function AssignmentsPage() {
  const mounted = useMounted();
  const assignments = useLogisticsStore((s) => s.assignments);
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const [statusFilter, setStatusFilter] = React.useState("ALL");

  if (!mounted) return null;

  const filtered = assignments.filter((a) =>
    statusFilter === "ALL" ? true : a.status === statusFilter
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101828] dark:text-white">
            Driver & Vehicle Assignments
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Active allocations, pending handover replacements, and revoked historical tokens.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="ALL">All Assignment States</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING_VERIFICATION">Pending Verification</option>
          <option value="PENDING_HANDOVER">Pending Handover</option>
          <option value="REPLACED">Replaced</option>
          <option value="COMPLETED">Completed</option>
          <option value="REVOKED">Revoked</option>
        </select>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Assignment Ledger ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-slate-800 dark:bg-slate-900">
                <tr>
                  <th className="px-4 py-3">Shipment</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">GPS Consent</th>
                  <th className="px-4 py-3">Assigned At</th>
                  <th className="px-4 py-3 text-right">Driver Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {filtered.slice(0, 40).map((a) => {
                  const sh = shipments.find((s) => s.id === a.shipmentId);
                  const drv = drivers.find((d) => d.id === a.driverId);
                  const veh = vehicles.find((v) => v.id === a.vehicleId);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/50">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/shipments/${a.shipmentId}`}
                          className="font-mono font-bold text-[#2563EB] hover:underline"
                        >
                          {sh?.trackingId ?? a.shipmentId}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {drv?.fullName ?? a.driverId}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#64748B]">
                        {veh?.registrationNumber ?? a.vehicleId}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            a.status === "ACTIVE"
                              ? "bg-emerald-50 text-[#059669]"
                              : a.status === "PENDING_HANDOVER" ||
                                a.status === "PENDING_VERIFICATION"
                              ? "bg-amber-50 text-[#D97706]"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {a.locationConsentGranted ? (
                          <span className="font-medium text-[#059669]">Granted</span>
                        ) : (
                          <span className="text-[#64748B]">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-[#64748B]">
                        {formatDateTime(a.assignedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link href={`/driver/assignment/${a.trackingToken}`} target="_blank">
                            <Button variant="ghost" size="sm" className="h-7 text-[11px]">
                              Assignment <ExternalLink className="h-3 w-3" />
                            </Button>
                          </Link>
                          <Link href={`/admin/shipments/${a.shipmentId}`}>
                            <Button variant="ghost" size="sm" className="h-7 text-[11px]">
                              <RefreshCw className="h-3 w-3" /> Manage
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
