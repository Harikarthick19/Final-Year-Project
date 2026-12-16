"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function DelaysPage() {
  const mounted = useMounted();
  const delayEvents = useLogisticsStore((s) => s.delayEvents);
  const runDelayScan = useLogisticsStore((s) => s.runDelayScan);
  const resolveDelayEvent = useLogisticsStore((s) => s.resolveDelayEvent);

  if (!mounted) return null;

  const activeDelays = delayEvents.filter((d) => !d.resolved);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
            Delay Alerts
          </h1>
          <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
            Review delayed shipments and notify customers of updated arrival times.
          </p>
        </div>

        <Button variant="primary" onClick={runDelayScan}>
          <Clock className="h-4 w-4" /> Check for Delays
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-[#D97706]" />
            Active Delays ({activeDelays.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {activeDelays.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              No active shipment delays right now.
            </p>
          ) : (
            activeDelays.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <Link
                      href={`/admin/shipments/${d.shipmentId}`}
                      className="font-semibold text-[#0071E3] hover:underline dark:text-[#409CFF]"
                    >
                      {d.shipmentTrackingId}
                    </Link>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-[#D97706] dark:bg-amber-500/20 dark:text-[#FBBF24]">
                      +{d.delayMinutes} mins
                    </span>
                  </div>
                  <p className="text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {d.reason}
                  </p>
                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    Updated arrival: {formatDateTime(d.revisedEtaAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Link href={`/admin/shipments/${d.shipmentId}`}>
                    <Button variant="outline" size="sm">
                      View Shipment
                    </Button>
                  </Link>
                  <Button
                    variant="success"
                    size="sm"
                    onClick={() => resolveDelayEvent(d.id)}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Mark Resolved
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
