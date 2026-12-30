"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  PhoneCall,
  RefreshCw,
  Send,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AiVoiceCallSimulator } from "@/components/verification/AiVoiceCallSimulator";
import {
  AdminCallMonitorDialog,
  DeviceStatusBadge,
  DriverPairingModal,
} from "@/components/verification/VoiceConnectAdminControls";
import { useMounted } from "@/hooks/useMounted";
import { useVoiceConnectAdmin } from "@/hooks/useVoiceConnectAdmin";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { Driver, DriverLanguage } from "@/types/logistics";

type VerifyTab = "PENDING" | "VERIFIED" | "FAILED";

export default function DriverVerificationCenterPage() {
  const mounted = useMounted();
  const challenges = useLogisticsStore((s) => s.challenges);
  const voiceCalls = useLogisticsStore((s) => s.voiceCalls);
  const shipments = useLogisticsStore((s) => s.shipments);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const drivers = useLogisticsStore((s) => s.drivers);
  const assignments = useLogisticsStore((s) => s.assignments);

  const resendSmsVerification = useLogisticsStore((s) => s.resendSmsVerification);
  const changeVerificationLanguage = useLogisticsStore(
    (s) => s.changeVerificationLanguage
  );

  const [tab, setTab] = React.useState<VerifyTab>("PENDING");
  const [expandedPreviewId, setExpandedPreviewId] = React.useState<string | null>(
    null
  );
  const [keptVerified, setKeptVerified] = React.useState<{
    id: string;
    tab: VerifyTab;
  } | null>(null);
  const [pairingDriver, setPairingDriver] = React.useState<Driver | null>(null);
  const [activeCallId, setActiveCallId] = React.useState<string | null>(null);

  const vehicles = useLogisticsStore((s) => s.vehicles);
  const addToast = useLogisticsStore((s) => s.addToast);
  const voice = useVoiceConnectAdmin(mounted);

  if (!mounted) return null;

  const pendingList = challenges.filter(
    (c) =>
      c.status === "PENDING" ||
      (keptVerified?.tab === "PENDING" && keptVerified.id === c.id)
  );
  const verifiedList = challenges.filter((c) => c.status === "VERIFIED");
  const failedList = challenges.filter(
    (c) =>
      c.status === "FAILED" ||
      c.status === "EXPIRED" ||
      c.status === "LOCKED" ||
      (keptVerified?.tab === "FAILED" && keptVerified.id === c.id)
  );

  const activeList =
    tab === "PENDING"
      ? pendingList
      : tab === "VERIFIED"
      ? verifiedList
      : failedList;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
          Driver Verification
        </h1>
        <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
          Confirm shipment pickups and driver assignments through automated calls and SMS.
        </p>
      </div>

      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E5EA] pb-3 dark:border-[#2A2D34]">
        {(
          [
            { id: "PENDING", label: "Pending", count: pendingList.length },
            { id: "VERIFIED", label: "Verified", count: verifiedList.length },
            { id: "FAILED", label: "Failed", count: failedList.length },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setKeptVerified(null);
                setTab(t.id);
              }}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
                active
                  ? "bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#101114]"
                  : "bg-white text-[#6E6E73] hover:text-[#1D1D1F] dark:bg-[#1A1C20] dark:text-[#A1A1AA]"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  active
                    ? "bg-white/20 text-white dark:bg-black/15 dark:text-[#101114]"
                    : "bg-[#F5F5F7] text-[#1D1D1F] dark:bg-[#23262B] dark:text-[#F5F5F7]"
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Verification Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {activeList.map((chk) => {
          const sh = shipments.find((s) => s.id === chk.shipmentId);
          const drv = drivers.find((d) => d.id === chk.driverId);
          const call = voiceCalls.find((v) => v.challengeId === chk.id);
          const asg = assignments.find((a) => a.id === chk.assignmentId);
          const voiceAnswered =
            call?.callStatus === "ANSWERED" || call?.callStatus === "COMPLETED";
          const smsDelivered = call?.smsDeliveryStatus === "DELIVERED";
          const confirmed = chk.status === "VERIFIED";
          const previewOpen = expandedPreviewId === chk.id;

          return (
            <Card key={chk.id}>
              <CardContent className="space-y-4 p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {drv?.fullName ?? chk.driverId}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                      <Link
                        href={`/admin/shipments/${chk.shipmentId}`}
                        className="font-semibold text-[#0071E3] hover:underline dark:text-[#409CFF]"
                      >
                        {sh?.trackingId ?? chk.shipmentId}
                      </Link>
                      <span>•</span>
                      <span>{chk.language}</span>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      confirmed
                        ? "bg-emerald-50 text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]"
                        : tab === "FAILED"
                        ? "bg-red-50 text-[#DC2626] dark:bg-[#F87171]/15 dark:text-[#F87171]"
                        : "bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]"
                    }`}
                  >
                    {confirmed ? "Verified" : tab === "FAILED" ? "Failed" : "Pending"}
                  </span>
                </div>

                {/* Simple Visual Sequence: Voice Call -> SMS Sent -> Driver Confirmed */}
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F5F5F7] p-3 text-xs dark:bg-[#23262B]">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        voiceAnswered
                          ? "text-[#16865C] dark:text-[#34D399]"
                          : "text-[#6E6E73]"
                      }`}
                    />
                    <span className="font-medium">Voice Call</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        smsDelivered
                          ? "text-[#16865C] dark:text-[#34D399]"
                          : "text-[#6E6E73]"
                      }`}
                    />
                    <span className="font-medium">SMS Sent</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        confirmed
                          ? "text-[#16865C] dark:text-[#34D399]"
                          : "text-[#6E6E73]/40"
                      }`}
                    />
                    <span className="font-medium">Driver Confirmed</span>
                  </div>
                </div>

                {/* Expandable AI Voice Preview (No Raw OTPs exposed) */}
                {call && (
                  <div className="rounded-xl border border-[#E5E5EA] px-3.5 py-2.5 text-sm dark:border-[#2A2D34]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPreviewId(previewOpen ? null : chk.id)
                      }
                      className="flex w-full items-center justify-between text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]"
                    >
                      <span>AI Voice Preview ({chk.language})</span>
                      {previewOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                    {previewOpen && (
                      <div className="mt-3">
                        <AiVoiceCallSimulator
                          challengeId={chk.id}
                          trackingId={sh?.trackingId ?? chk.shipmentId}
                          driverName={drv?.fullName ?? "Driver"}
                          language={chk.language}
                          warehouseName={
                            warehouses.find((w) => w.id === sh?.warehouseId)?.name
                          }
                          mode="preview"
                          isVerified={confirmed}
                          demoOtpHint={chk.demoHintOtp}
                          onLanguageChange={(lang: DriverLanguage) =>
                            changeVerificationLanguage(chk.id, lang)
                          }
                          onVerifiedComplete={() =>
                            setKeptVerified({ id: chk.id, tab })
                          }
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* State-Specific Contextual Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    {formatDateTime(chk.verifiedAt ?? chk.lastSentAt)}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {drv && (
                      <DeviceStatusBadge
                        status={voice.driverStatuses[drv.id]?.connection_status}
                      />
                    )}
                    {tab === "PENDING" && (
                      <>
                        {drv && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setPairingDriver(drv)}
                            >
                              <Smartphone className="h-3.5 w-3.5" /> Pair Phone
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={async () => {
                                try {
                                  const veh = vehicles.find(
                                    (v) => v.id === drv.assignedVehicleId
                                  );
                                  const wh = warehouses.find(
                                    (w) => w.id === sh?.warehouseId
                                  );
                                  const liveCall = await voice.initiateCall({
                                    driver: drv,
                                    shipment: sh ?? null,
                                    vehicle: veh ?? null,
                                    warehouse: wh ?? null,
                                    language: chk.language,
                                  });
                                  setActiveCallId(liveCall.call_id);
                                } catch (err) {
                                  addToast({
                                    title: "Pair mobile device first",
                                    description:
                                      err instanceof Error
                                        ? err.message
                                        : "Device is offline or not paired",
                                    variant: "warning",
                                  });
                                  setPairingDriver(drv);
                                }
                              }}
                            >
                              <PhoneCall className="h-3.5 w-3.5" /> Initiate Driver Call
                            </Button>
                          </>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => resendSmsVerification(chk.id)}
                        >
                          <Send className="h-3.5 w-3.5" /> Resend SMS
                        </Button>
                        {asg && (
                          <Link
                            href={`/driver/verify/${asg.trackingToken}`}
                            target="_blank"
                          >
                            <Button variant="outline" size="sm">
                              Driver Screen <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        )}
                      </>
                    )}

                    {tab === "FAILED" && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => resendSmsVerification(chk.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Retry Verification
                      </Button>
                    )}

                    {tab === "VERIFIED" && (
                      <Link href={`/admin/shipments/${chk.shipmentId}`}>
                        <Button variant="outline" size="sm">
                          View Confirmation
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {activeList.length === 0 && (
          <Card className="md:col-span-2">
            <CardContent className="p-10 text-center text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              No {tab.toLowerCase()} driver verifications at the moment.
            </CardContent>
          </Card>
        )}
      </div>

      <DriverPairingModal
        open={Boolean(pairingDriver)}
        onOpenChange={(open) => !open && setPairingDriver(null)}
        driver={pairingDriver}
        vehicle={
          pairingDriver?.assignedVehicleId
            ? vehicles.find((v) => v.id === pairingDriver.assignedVehicleId)
            : null
        }
        deviceStatus={
          pairingDriver ? voice.driverStatuses[pairingDriver.id] : null
        }
        networkInfo={voice.networkInfo}
        wsConnected={voice.wsConnected}
        onCreatePairing={voice.createPairing}
        onDisconnect={voice.disconnectDevice}
        onTestCall={async (drv) => {
          const veh = vehicles.find((v) => v.id === drv.assignedVehicleId);
          const call = await voice.initiateCall({
            driver: drv,
            vehicle: veh ?? null,
            isTestCall: true,
          });
          setPairingDriver(null);
          setActiveCallId(call.call_id);
        }}
      />

      <AdminCallMonitorDialog
        call={voice.calls.find((c) => c.call_id === activeCallId) ?? null}
        onClose={() => setActiveCallId(null)}
        onCancelCall={voice.cancelCall}
        onCallAgain={async (prevCall) => {
          const drv = drivers.find((d) => d.id === prevCall.driver_id);
          if (!drv) return;
          const sh = shipments.find((s) => s.id === prevCall.shipment_id);
          const veh = vehicles.find((v) => v.id === drv.assignedVehicleId);
          const wh = warehouses.find((w) => w.id === sh?.warehouseId);
          const next = await voice.initiateCall({
            driver: drv,
            shipment: sh ?? null,
            vehicle: veh ?? null,
            warehouse: wh ?? null,
            isTestCall: prevCall.is_test_call,
          });
          setActiveCallId(next.call_id);
        }}
        onResendCode={voice.resendPickupCode}
      />
    </div>
  );
}
