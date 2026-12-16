"use client";

import * as React from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useMounted } from "@/hooks/useMounted";
import { exportRowsToCsv } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function ReportsPage() {
  const mounted = useMounted();
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const voiceCalls = useLogisticsStore((s) => s.voiceCalls);
  const notifications = useLogisticsStore((s) => s.notifications);

  if (!mounted) return null;

  const reportDefinitions = [
    {
      title: "Shipment Lifecycle & SLA Report",
      description:
        "Complete ledger of all registered warehouse shipments, priorities, origins, destinations, and delivery timestamps.",
      count: shipments.length,
      onDownload: () =>
        exportRowsToCsv(
          "report-shipments-sla.csv",
          shipments.map((s) => ({
            TrackingID: s.trackingId,
            OrderID: s.orderId,
            Status: s.status,
            Priority: s.priority,
            Origin: s.pickupLocation.city,
            Destination: s.deliveryLocation.city,
            WeightKg: s.parcelWeightKg,
            ExpectedDelivery: s.expectedDeliveryAt,
            DeliveredAt: s.deliveredAt ?? "",
          }))
        ),
    },
    {
      title: "Driver Utilization & Language Report",
      description:
        "Driver directory compliance, preferred voice verification languages, completed deliveries, and on-time rates.",
      count: drivers.length,
      onDownload: () =>
        exportRowsToCsv(
          "report-drivers-utilization.csv",
          drivers.map((d) => ({
            DriverID: d.id,
            Name: d.fullName,
            Language: d.preferredLanguage,
            Availability: d.availability,
            CompletedShipments: d.completedShipments,
            OnTimeRatePct: d.onTimeRate,
          }))
        ),
    },
    {
      title: "Fleet Vehicle Compliance Report",
      description:
        "Vehicle types, payload capacities, maintenance status, and insurance expiry dates.",
      count: vehicles.length,
      onDownload: () =>
        exportRowsToCsv(
          "report-fleet-compliance.csv",
          vehicles.map((v) => ({
            VehicleID: v.id,
            Registration: v.registrationNumber,
            Type: v.vehicleType,
            CapacityKg: v.capacityKg,
            Availability: v.availability,
            Maintenance: v.maintenanceStatus,
            InsuranceExpiry: v.insuranceExpiry,
          }))
        ),
    },
    {
      title: "AI Voice Verification & SMS Audit Report",
      description:
        "Multilingual voice call statuses, durations, retries, and customer notification delivery outcomes.",
      count: voiceCalls.length + notifications.length,
      onDownload: () =>
        exportRowsToCsv(
          "report-voice-sms-audit.csv",
          voiceCalls.map((c) => ({
            CallID: c.id,
            Driver: c.driverName,
            Language: c.language,
            CallStatus: c.callStatus,
            DurationSec: c.durationSeconds,
            SmsStatus: c.smsDeliveryStatus,
            InitiatedAt: c.initiatedAt,
          }))
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#101828] dark:text-white">
          Operational Reports & Exports
        </h1>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Generate CSV compliance and operational extracts directly from synchronized logistics data.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {reportDefinitions.map((rep) => (
          <Card key={rep.title}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheet className="h-4 w-4 text-[#2563EB]" />
                {rep.title}
              </CardTitle>
              <CardDescription>{rep.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#64748B] tabular-nums">
                {rep.count} live records ready
              </span>
              <Button variant="outline" size="sm" onClick={rep.onDownload}>
                <Download className="h-3.5 w-3.5" /> Download CSV
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
