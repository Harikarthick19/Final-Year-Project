"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, MapPin, PhoneCall, ShieldCheck, Smartphone, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectNative } from "@/components/ui/input";
import {
  AdminCallMonitorDialog,
  DeviceStatusBadge,
  DriverPairingModal,
} from "@/components/verification/VoiceConnectAdminControls";
import { SUPPORTED_LANGUAGES } from "@/config/constants";
import { useMounted } from "@/hooks/useMounted";
import { useVoiceConnectAdmin } from "@/hooks/useVoiceConnectAdmin";
import { formatDateTime, maskMobile } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { DriverLanguage } from "@/types/logistics";

export default function DriverDetailPage() {
  const mounted = useMounted();
  const params = useParams<{ id: string }>();
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const shipments = useLogisticsStore((s) => s.shipments);
  const assignments = useLogisticsStore((s) => s.assignments);
  const voiceCalls = useLogisticsStore((s) => s.voiceCalls);
  const updateDriver = useLogisticsStore((s) => s.updateDriver);
  const toggleDriverActive = useLogisticsStore((s) => s.toggleDriverActive);
  const addToast = useLogisticsStore((s) => s.addToast);

  const [pairingOpen, setPairingOpen] = React.useState(false);
  const [activeCallId, setActiveCallId] = React.useState<string | null>(null);
  const voice = useVoiceConnectAdmin(mounted);

  const driver = drivers.find((d) => d.id === params.id);
  if (!mounted) return null;

  if (!driver) {
    return (
      <div className="space-y-4">
        <Link href="/admin/drivers" className="text-xs text-[#2563EB] hover:underline">
          ← Back to Drivers
        </Link>
        <Card>
          <CardContent className="p-8 text-center text-sm text-[#64748B]">
            Driver record not found.
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentShipment = shipments.find((s) => s.id === driver.currentShipmentId);
  const assignedVehicle = vehicles.find((v) => v.id === driver.assignedVehicleId);
  const history = assignments.filter((a) => a.driverId === driver.id);
  const calls = voiceCalls.filter((c) => c.driverId === driver.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/drivers"
            className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#101828]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Drivers
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#101828] dark:text-white">
            {driver.fullName}
          </h1>
          <p className="font-mono text-xs text-[#64748B]">
            {driver.id} • {maskMobile(driver.mobile)} • Licence {driver.licenceNumber}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DeviceStatusBadge status={voice.driverStatuses[driver.id]?.connection_status} />
          <Button variant="primary" size="sm" onClick={() => setPairingOpen(true)}>
            <Smartphone className="h-3.5 w-3.5" /> Connect Driver Device
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                const call = await voice.initiateCall({
                  driver,
                  shipment: currentShipment ?? null,
                  vehicle: assignedVehicle ?? null,
                  isTestCall: !currentShipment,
                });
                setActiveCallId(call.call_id);
              } catch (err) {
                addToast({
                  title: "Call not started",
                  description: err instanceof Error ? err.message : "Pair mobile device first",
                  variant: "error",
                });
              }
            }}
          >
            <PhoneCall className="h-3.5 w-3.5" />
            {currentShipment ? "Initiate Driver Call" : "Test Call"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => toggleDriverActive(driver.id)}>
            {driver.active ? "Deactivate Driver" : "Activate Driver"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Profile & Voice Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block text-[#64748B]">Preferred Voice Language</label>
              <SelectNative
                value={driver.preferredLanguage}
                onChange={(e) =>
                  updateDriver(driver.id, {
                    preferredLanguage: e.target.value as DriverLanguage,
                  })
                }
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                Verification: {driver.verificationStatus}
              </div>
              <p className="mt-1 text-[#64748B]">
                Completed Shipments: <strong className="tabular-nums">{driver.completedShipments}</strong> • On-time:{" "}
                <strong className="tabular-nums">{driver.onTimeRate}%</strong>
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] p-3 dark:border-slate-800">
              <div className="flex items-center gap-1.5 font-semibold">
                <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                Last Authorized Location
              </div>
              <p className="mt-1 text-[#64748B]">
                {driver.lastKnownLocation
                  ? `${driver.lastKnownLocation.city ?? "Corridor"} (${driver.lastKnownLocation.lat}, ${driver.lastKnownLocation.lng})`
                  : "No active consent telemetry"}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Updated: {formatDateTime(driver.lastLocationUpdate)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Current Assignment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {currentShipment ? (
              <div className="space-y-2">
                <Link
                  href={`/admin/shipments/${currentShipment.id}`}
                  className="font-mono text-sm font-bold text-[#2563EB] hover:underline"
                >
                  {currentShipment.trackingId}
                </Link>
                <p className="text-[#64748B]">
                  {currentShipment.pickupLocation.city} → {currentShipment.deliveryLocation.city}
                </p>
                <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-900">
                  <Truck className="h-4 w-4 text-[#2563EB]" />
                  <span className="font-mono font-semibold">
                    {assignedVehicle?.registrationNumber}
                  </span>
                  <span className="text-[#64748B]">({assignedVehicle?.vehicleType})</span>
                </div>
              </div>
            ) : (
              <p className="text-[#64748B]">
                Driver is currently available with no active shipment assignment.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <PhoneCall className="h-4 w-4 text-[#2563EB]" />
              Assignment & Voice History ({history.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {history.map((a) => {
              const sh = shipments.find((s) => s.id === a.shipmentId);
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
                    {formatDateTime(a.assignedAt)}
                  </p>
                </div>
              );
            })}
            {calls.slice(0, 2).map((c) => (
              <div key={c.id} className="rounded bg-blue-50/50 p-2 text-[11px] dark:bg-blue-950/30">
                <span className="font-semibold">
                  {c.language} Voice ({c.callStatus})
                </span>
                <p className="mt-0.5 line-clamp-2 text-[#64748B]">{c.transcriptPreview}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <DriverPairingModal
        open={pairingOpen}
        onOpenChange={setPairingOpen}
        driver={driver}
        vehicle={assignedVehicle ?? null}
        deviceStatus={voice.driverStatuses[driver.id]}
        networkInfo={voice.networkInfo}
        wsConnected={voice.wsConnected}
        onCreatePairing={voice.createPairing}
        onDisconnect={voice.disconnectDevice}
        onTestCall={async (drv) => {
          const call = await voice.initiateCall({
            driver: drv,
            vehicle: assignedVehicle ?? null,
            isTestCall: true,
          });
          setPairingOpen(false);
          setActiveCallId(call.call_id);
        }}
      />

      <AdminCallMonitorDialog
        call={voice.calls.find((c) => c.call_id === activeCallId) ?? null}
        onClose={() => setActiveCallId(null)}
        onCancelCall={voice.cancelCall}
        onCallAgain={async () => {
          const next = await voice.initiateCall({
            driver,
            shipment: currentShipment ?? null,
            vehicle: assignedVehicle ?? null,
            isTestCall: !currentShipment,
          });
          setActiveCallId(next.call_id);
        }}
        onResendCode={voice.resendPickupCode}
      />
    </div>
  );
}
