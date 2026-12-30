"use client";

import * as React from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  PhoneCall,
  PhoneOff,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Unplug,
  Wifi,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type {
  DeviceConnectionState,
  DriverDeviceStatusRow,
  LiveVoiceCallRecord,
  NetworkInfoSnapshot,
  PairingCreatedResponse,
} from "@/hooks/useVoiceConnectAdmin";
import type { Driver, Vehicle } from "@/types/logistics";

export function DeviceStatusBadge({
  status,
}: {
  status?: DeviceConnectionState;
}) {
  const s = status || "NOT_PAIRED";
  const meta: Record<
    DeviceConnectionState,
    { dot: string; label: string; badgeClass: string }
  > = {
    CONNECTED: {
      dot: "🟢",
      label: "Connected",
      badgeClass:
        "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30",
    },
    RECONNECTING: {
      dot: "🟡",
      label: "Reconnecting",
      badgeClass:
        "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30",
    },
    OFFLINE: {
      dot: "🔴",
      label: "Offline",
      badgeClass:
        "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30",
    },
    NOT_PAIRED: {
      dot: "⚪",
      label: "Not Paired",
      badgeClass:
        "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
    },
    REVOKED: {
      dot: "⚪",
      label: "Not Paired",
      badgeClass:
        "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
    },
  };
  const info = meta[s];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${info.badgeClass}`}
    >
      <span aria-hidden="true">{info.dot}</span>
      <span>{info.label}</span>
    </span>
  );
}

const CALL_STATUS_LABELS: Record<string, string> = {
  INITIALISING: "Initialising",
  CONNECTING: "Connecting",
  RINGING: "Ringing",
  ANSWERED: "Answered",
  AWAITING_DRIVER_RESPONSE: "Awaiting Driver Response",
  AWAITING_PICKUP_CODE: "Awaiting Pickup Code",
  VERIFYING: "Verifying",
  VERIFIED: "Verified",
  DECLINED: "Declined",
  MISSED: "Missed",
  CANCELLED: "Cancelled",
  DISCONNECTED: "Disconnected",
  FAILED: "Failed",
  EXPIRED: "Expired",
};

export function DriverPairingModal({
  open,
  onOpenChange,
  driver,
  vehicle,
  deviceStatus,
  networkInfo,
  wsConnected,
  onCreatePairing,
  onDisconnect,
  onTestCall,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  driver: Driver | null;
  vehicle?: Vehicle | null;
  deviceStatus?: DriverDeviceStatusRow | null;
  networkInfo: NetworkInfoSnapshot | null;
  wsConnected: boolean;
  onCreatePairing: (
    driver: Driver,
    vehicle?: Vehicle | null,
    overrideBaseUrl?: string
  ) => Promise<PairingCreatedResponse>;
  onDisconnect: (driverId: string) => Promise<void>;
  onTestCall: (driver: Driver) => Promise<void>;
}) {
  const [pairing, setPairing] = React.useState<PairingCreatedResponse | null>(null);
  const [customBaseUrl, setCustomBaseUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState("");

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setPairing(null);
      setError("");
      setCopied(false);
    }
    onOpenChange(nextOpen);
  };

  if (!driver) return null;

  const generateQr = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await onCreatePairing(
        driver,
        vehicle,
        customBaseUrl.trim() || undefined
      );
      setPairing(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate QR code");
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!pairing) return;
    await navigator.clipboard.writeText(pairing.pairing_url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[#0071E3]" />
            LogiCore Voice Connect — Pair {driver.fullName}
          </DialogTitle>
          <DialogDescription>
            Pair {driver.fullName}&apos;s actual mobile phone using a single-use LAN/HTTPS QR code (no driver username or password required).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {/* Current Device Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.04]">
            <div>
              <div className="text-xs text-[#6E6E73] dark:text-slate-400">
                Mobile Device Status
              </div>
              <div className="mt-1 flex items-center gap-2">
                <DeviceStatusBadge status={deviceStatus?.connection_status} />
                {deviceStatus?.device_label && (
                  <span className="text-xs text-[#6E6E73] dark:text-slate-300">
                    {deviceStatus.device_label}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {deviceStatus?.connection_status === "CONNECTED" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void onTestCall(driver)}
                  >
                    <PhoneCall className="h-3.5 w-3.5 text-emerald-500" /> Test Call
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void onDisconnect(driver.id)}
                  >
                    <Unplug className="h-3.5 w-3.5 text-rose-500" /> Disconnect
                  </Button>
                </>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
              {error}
            </div>
          )}

          {/* Optional Custom Mobile URL / Tunnel Override */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#6E6E73] dark:text-slate-300">
              Mobile Accessible Origin (Auto-detected LAN/HTTPS; override if using tunnel)
            </label>
            <Input
              value={customBaseUrl}
              onChange={(e) => setCustomBaseUrl(e.target.value)}
              placeholder={
                networkInfo?.mobileBaseUrl || "https://192.168.x.x:3443"
              }
              className="font-mono text-xs"
            />
          </div>

          <Button
            variant="primary"
            className="w-full"
            disabled={busy}
            onClick={generateQr}
          >
            <QrCode className="h-4 w-4" />
            {busy
              ? "Generating Single-Use QR..."
              : pairing
              ? "Regenerate New QR & Pairing Code"
              : "Generate Pairing QR Code"}
          </Button>

          {/* Generated QR & Single-Use Code */}
          {pairing && (
            <div className="space-y-3 rounded-2xl border border-[#0071E3]/30 bg-white p-4 text-center dark:border-sky-400/30 dark:bg-[#0B101D]">
              <div
                className="mx-auto inline-block rounded-2xl bg-white p-3 shadow-sm"
                dangerouslySetInnerHTML={{ __html: pairing.qr_svg }}
              />

              <div className="rounded-xl bg-slate-100 px-3 py-2 dark:bg-white/[0.06]">
                <div className="text-[11px] text-[#6E6E73] dark:text-slate-400">
                  Single-Use 6-Digit Pairing Code (15 min expiry)
                </div>
                <div className="font-mono text-2xl font-bold tracking-[0.25em] text-[#0071E3] dark:text-sky-300">
                  {pairing.pairing_code}
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left dark:border-white/10">
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#526075] dark:text-slate-300">
                  {pairing.pairing_url}
                </span>
                <Button variant="ghost" size="sm" onClick={copyLink}>
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
          )}

          {/* Network & Mobile Diagnostics Panel (Step 9) */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex items-center gap-1.5 font-semibold">
              <Wifi className="h-3.5 w-3.5 text-[#0071E3]" />
              Network &amp; Mobile Diagnostics
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div>
                LAN IP: <strong>{networkInfo?.lanIp || "Not detected"}</strong>
              </div>
              <div>
                Backend:{" "}
                <strong>
                  {networkInfo?.backendHealthy ? "Online" : "Offline"}
                </strong>
              </div>
              <div>
                Admin WS:{" "}
                <strong>{wsConnected ? "Live Connected" : "Connecting"}</strong>
              </div>
              <div>
                HTTPS Proxy:{" "}
                <strong>
                  {networkInfo?.httpsProxyActive
                    ? `Active (:${networkInfo.httpsPort})`
                    : "HTTP Only"}
                </strong>
              </div>
              <div>
                Phone Sound:{" "}
                <strong>
                  {deviceStatus?.sound_enabled ? "Enabled" : "Tap on Phone"}
                </strong>
              </div>
              <div>
                Phone Push / GPS:{" "}
                <strong>
                  {deviceStatus?.notifications_enabled ? "Push On" : "Off"} /{" "}
                  {deviceStatus?.gps_permission || "UNKNOWN"}
                </strong>
              </div>
              <div className="col-span-2">
                Browser Voices Detected on Phone:{" "}
                <strong>{deviceStatus?.speech_voices_count ?? 0}</strong>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AdminCallMonitorDialog({
  call,
  onClose,
  onCancelCall,
  onCallAgain,
  onResendCode,
}: {
  call: LiveVoiceCallRecord | null;
  onClose: () => void;
  onCancelCall: (callId: string) => Promise<LiveVoiceCallRecord>;
  onCallAgain: (call: LiveVoiceCallRecord) => Promise<void>;
  onResendCode: (callId: string) => Promise<LiveVoiceCallRecord>;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  React.useEffect(() => {
    if (!call) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [call]);

  if (!call) return null;

  const isActive = [
    "INITIALISING",
    "CONNECTING",
    "RINGING",
    "ANSWERED",
    "AWAITING_DRIVER_RESPONSE",
    "AWAITING_PICKUP_CODE",
    "VERIFYING",
  ].includes(call.status);

  const liveDurationSec =
    call.answered_at && !call.ended_at
      ? Math.max(0, Math.round((nowMs - new Date(call.answered_at).getTime()) / 1000))
      : call.duration_seconds;

  const handleCancel = async () => {
    setBusy(true);
    setError("");
    try {
      await onCancelCall(call.call_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancel failed");
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setError("");
    try {
      await onResendCode(call.call_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cooldown active");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(call)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <PhoneCall className="h-5 w-5 text-[#0071E3]" />
              LogiCore Voice Connect — Call Status
            </span>
            <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-semibold text-[#0071E3] dark:text-sky-300">
              {CALL_STATUS_LABELS[call.status] || call.status}
            </span>
          </DialogTitle>
          <DialogDescription>
            Real-time cross-device verification session ({call.call_id})
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {/* Core Telemetry */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-white/10 dark:bg-white/[0.04]">
            <div>
              <span className="text-[#6E6E73] dark:text-slate-400">Driver</span>
              <p className="font-semibold">{call.driver_name}</p>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-slate-400">Mobile</span>
              <p className="font-mono">{call.driver_mobile_masked}</p>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-slate-400">Shipment ID</span>
              <p className="font-mono font-bold text-[#0071E3] dark:text-sky-300">
                {call.shipment_tracking_id}
              </p>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-slate-400">Vehicle</span>
              <p className="font-mono font-semibold">{call.vehicle_reg}</p>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-slate-400">Language</span>
              <p className="font-semibold">{call.language}</p>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-slate-400">
                Call Duration
              </span>
              <p className="font-mono font-semibold">{liveDurationSec}s</p>
            </div>
          </div>

          {/* Designated MacBook Warehouse Verification Screen for 6-Digit Pickup Code */}
          {call.warehouse_demo_pickup_code && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-50 p-4 text-center dark:border-amber-400/30 dark:bg-amber-500/12">
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <KeyRound className="h-4 w-4" />
                Warehouse Demonstration Pickup Verification Code
              </div>
              <p className="mt-1 text-[11px] text-amber-700/80 dark:text-amber-200/80">
                Tell or show this server-generated 6-digit code to {call.driver_name} so they enter it on their mobile keypad:
              </p>
              <div className="mt-2 font-mono text-3xl font-extrabold tracking-[0.28em] text-[#0F172A] dark:text-white">
                {call.warehouse_demo_pickup_code}
              </div>
              <div className="mt-2 flex items-center justify-center gap-3 text-[11px] text-amber-800/80 dark:text-amber-200/80">
                <span>Attempts left: {call.attempts_remaining}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResend}
                  className="font-semibold underline"
                >
                  Regenerate Code (30s cooldown)
                </button>
              </div>
            </div>
          )}

          {call.status === "VERIFIED" && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-400/40 bg-emerald-50 p-4 text-xs font-medium text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-500" />
              <div>
                <p className="font-bold">Driver Verified via Voice Connect</p>
                <p className="mt-0.5">
                  {call.pickup_confirmed
                    ? "Physical consignment pickup confirmed — live GPS tracking ready."
                    : "Awaiting separate physical pickup confirmation tap on driver phone."}
                </p>
              </div>
            </div>
          )}

          {call.failure_reason && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
              {call.failure_reason}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {isActive ? (
              <Button variant="destructive" disabled={busy} onClick={handleCancel}>
                <PhoneOff className="h-4 w-4" /> Cancel Call
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void onCallAgain(call)}
              >
                <RefreshCw className="h-4 w-4" /> Call Again
              </Button>
            )}
            <Button variant="outline" onClick={onClose}>
              <CheckCircle2 className="h-4 w-4" /> Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
