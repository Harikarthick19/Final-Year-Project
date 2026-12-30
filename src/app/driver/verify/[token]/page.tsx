"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  LocateFixed,
  MessageSquare,
  PackageCheck,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { requestBrowserGpsFix } from "@/adapters/gpsSourceAdapter";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AiVoiceCallSimulator } from "@/components/verification/AiVoiceCallSimulator";
import { BRAND_CONFIG } from "@/config/brand";
import { useMounted } from "@/hooks/useMounted";
import { formatRelativeMinutes } from "@/lib/utils";
import { buildDriverSmsMessage } from "@/services/voiceTemplates";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { DriverLanguage } from "@/types/logistics";

export default function DriverVerifyMobilePage() {
  const mounted = useMounted();
  const params = useParams<{ token: string }>();
  const token = params.token;

  const assignments = useLogisticsStore((s) => s.assignments);
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const challenges = useLogisticsStore((s) => s.challenges);

  const verifyDriverOtpOnly = useLogisticsStore((s) => s.verifyDriverOtpOnly);
  const confirmDriverPickup = useLogisticsStore((s) => s.confirmDriverPickup);
  const resendSmsVerification = useLogisticsStore((s) => s.resendSmsVerification);
  const changeVerificationLanguage = useLogisticsStore(
    (s) => s.changeVerificationLanguage
  );
  const grantLocationConsent = useLogisticsStore((s) => s.grantLocationConsent);
  const denyLocationConsent = useLogisticsStore((s) => s.denyLocationConsent);
  const submitDriverLocation = useLogisticsStore((s) => s.submitDriverLocation);

  const [digits, setDigits] = React.useState(["", "", "", ""]);
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);
  const [feedback, setFeedback] = React.useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [gpsState, setGpsState] = React.useState<
    "idle" | "waiting" | "active" | "denied" | "unavailable"
  >("idle");
  const [gpsMessage, setGpsMessage] = React.useState("");
  const [textScale, setTextScale] = React.useState<"normal" | "large" | "xl">("normal");
  const [method, setMethod] = React.useState<"SILENT_WEB" | "VOICE_DTMF" | "WAREHOUSE_QR" | "ASSISTED">("SILENT_WEB");
  const [dtmfStatus, setDtmfStatus] = React.useState<string>("");

  if (!mounted) return null;

  const assignment = assignments.find((a) => a.trackingToken === token);
  const shipment = assignment
    ? shipments.find((s) => s.id === assignment.shipmentId)
    : undefined;
  const driver = assignment
    ? drivers.find((d) => d.id === assignment.driverId)
    : undefined;
  const vehicle = assignment
    ? vehicles.find((v) => v.id === assignment.vehicleId)
    : undefined;
  const warehouse = shipment
    ? warehouses.find((w) => w.id === shipment.warehouseId)
    : undefined;
  const challenge = assignment
    ? challenges.find((c) => c.assignmentId === assignment.id)
    : undefined;

  if (!assignment || !shipment) {
    return (
      <div className="relative min-h-screen px-4 py-12">
        <SpatialBackdrop />
        <div className="mx-auto max-w-md rounded-2xl border border-[#E5E5EA] bg-white p-8 text-center dark:border-[#2A2D34] dark:bg-[#1A1C20]">
          <AlertCircle className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h1 className="mt-3 font-display text-xl font-bold">
            Verification Link Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            This shipment link is invalid or expired. Please ask dispatch for a new SMS link.
          </p>
        </div>
      </div>
    );
  }

  const isRevoked =
    assignment.status === "REVOKED" || assignment.status === "REPLACED";
  const isOtpVerified = challenge?.status === "VERIFIED";
  const isPickupConfirmed =
    Boolean(challenge?.pickupConfirmed) || assignment.status === "ACTIVE";

  const handleDigitChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[idx] = "";
      setDigits(next);
      return;
    }
    if (clean.length > 1) {
      const pasted = clean.slice(0, 4).split("");
      const next = ["", "", "", ""];
      pasted.forEach((ch, i) => {
        next[i] = ch;
      });
      setDigits(next);
      inputRefs.current[Math.min(3, pasted.length - 1)]?.focus();
      return;
    }
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (idx < 3) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (text.length > 0) {
      e.preventDefault();
      const next = ["", "", "", ""];
      text.split("").forEach((ch, i) => {
        next[i] = ch;
      });
      setDigits(next);
      inputRefs.current[Math.min(3, text.length - 1)]?.focus();
    }
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyDriverOtpOnly({
      token,
      otp: digits.join(""),
    });
    setFeedback({ ok: res.ok, message: res.message });
  };

  const handleConfirmPickup = async () => {
    const res = confirmDriverPickup(token);
    setFeedback({ ok: res.ok, message: res.message });
    if (res.ok) {
      // Attempt automatic location capture when pickup is confirmed
      const gps = await requestBrowserGpsFix(4000);
      if (gps.ok) {
        grantLocationConsent(token);
        submitDriverLocation({
          token,
          lat: gps.reading.lat,
          lng: gps.reading.lng,
          accuracyMeters: gps.reading.accuracyMeters,
          speedKmh: gps.reading.speedKmh,
          headingDeg: gps.reading.headingDeg,
          source: "BROWSER_GEOLOCATION",
        });
        setGpsState("active");
        setGpsMessage("Tracking active.");
      }
    }
  };

  const handleEnableTracking = async () => {
    setGpsState("waiting");
    setGpsMessage("Waiting for location...");
    const result = await requestBrowserGpsFix();
    if (!result.ok) {
      if (result.reason === "PERMISSION_DENIED") {
        denyLocationConsent(token, result.message);
        setGpsState("denied");
        setGpsMessage("Location permission denied.");
      } else {
        setGpsState("unavailable");
        setGpsMessage("Connection unavailable.");
      }
      return;
    }

    grantLocationConsent(token);
    const submitRes = submitDriverLocation({
      token,
      lat: result.reading.lat,
      lng: result.reading.lng,
      accuracyMeters: result.reading.accuracyMeters,
      speedKmh: result.reading.speedKmh,
      headingDeg: result.reading.headingDeg,
      source: "BROWSER_GEOLOCATION",
    });

    if (submitRes.ok) {
      setGpsState("active");
      setGpsMessage("Tracking active.");
    } else {
      setGpsState("unavailable");
      setGpsMessage(submitRes.message);
    }
  };

  return (
    <div
      className={`relative min-h-screen px-4 py-6 ${
        textScale === "xl" ? "text-lg" : textScale === "large" ? "text-base" : "text-sm"
      }`}
    >
      <SpatialBackdrop />
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] text-white shadow-md">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-base font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                {BRAND_CONFIG.productName}
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Accessible Pickup Verification
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1" role="group" aria-label="Text size">
            {(["normal", "large", "xl"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setTextScale(sz)}
                className={`rounded-lg border px-2 py-1 text-xs font-semibold ${
                  textScale === sz
                    ? "border-[#0071E3] bg-[#0071E3] text-white"
                    : "border-white/20 bg-white/10 text-slate-300"
                }`}
              >
                {sz === "normal" ? "A" : sz === "large" ? "A+" : "A++"}
              </button>
            ))}
          </div>
        </div>

        {/* 6-Language Switcher + Reviewed Indicator */}
        {challenge && (
          <Card>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Language / மொழி / भाषा</span>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                  {["English", "Tamil", "Hindi"].includes(challenge.language)
                    ? "Reviewed translation"
                    : "Draft translation"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(["English", "Tamil", "Hindi", "Telugu", "Malayalam", "Kannada"] as DriverLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => changeVerificationLanguage(challenge.id, lang)}
                    className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      challenge.language === lang
                        ? "border-[#0071E3] bg-[#0071E3] text-white"
                        : "border-white/15 bg-white/[0.05] text-slate-300"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Use Another Method Switcher */}
        <Card>
          <CardContent className="space-y-2.5 p-4">
            <div className="text-xs font-semibold">
              Verification Channel (Use another method)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "SILENT_WEB", label: "Silent SMS / Web" },
                { id: "VOICE_DTMF", label: "Voice / DTMF (1–5)" },
                { id: "WAREHOUSE_QR", label: "Warehouse QR" },
                { id: "ASSISTED", label: "Staff Assisted" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id as typeof method)}
                  className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold ${
                    method === m.id
                      ? "border-sky-400 bg-sky-500/20 text-white"
                      : "border-white/15 bg-white/[0.04] text-slate-300"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {method === "VOICE_DTMF" && (
              <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs">
                <p>Visual Keypad Guide: 1 Accept • 2 Decline • 3 Repeat • 4 Language • 5 Help (Answering alone never releases cargo)</p>
                <div className="flex gap-1.5">
                  {[
                    { d: "1", msg: "Accepted assignment — enter pickup code below to verify." },
                    { d: "2", msg: "Declined assignment — dispatch notified." },
                    { d: "3", msg: "Instructions repeated visually and via audio." },
                    { d: "4", msg: "Use the language pills above to switch." },
                    { d: "5", msg: "Warehouse supervisor assistance requested." },
                  ].map((k) => (
                    <Button key={k.d} type="button" size="sm" variant="outline" onClick={() => setDtmfStatus(k.msg)}>
                      {k.d}
                    </Button>
                  ))}
                </div>
                {dtmfStatus && <p className="font-semibold text-sky-300">{dtmfStatus}</p>}
              </div>
            )}
            {method === "WAREHOUSE_QR" && (
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs">
                <div className="font-semibold text-white">Time-Limited Warehouse QR &amp; Short Code</div>
                <p className="mt-1 text-slate-300">
                  Bound to {shipment.trackingId} &amp; {vehicle?.registrationNumber ?? "assigned vehicle"}. Scan at the warehouse gate or enter your short code in the form below. Zero personal details are encoded in the QR.
                </p>
              </div>
            )}
            {method === "ASSISTED" && (
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <div className="font-semibold">Accessible Two-Person Warehouse Exception</div>
                <p className="mt-1">
                  If your phone has no battery, no signal, or an inaccessible keypad, a warehouse employee verifies your identity and vehicle while a different manager approves release. Recorded separately as &quot;Approved exception&quot;.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {isRevoked && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-[#DC2626] dark:border-[#F87171]/30 dark:bg-[#F87171]/10 dark:text-[#F87171]">
            This shipment was reassigned to another driver. Your link is no longer active.
          </div>
        )}

        {/* Shipment Reference Card */}
        <Card>
          <CardContent className="space-y-2.5 p-5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                Shipment reference
              </span>
              <span className="font-bold">{shipment.trackingId}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                Pickup warehouse
              </span>
              <span className="font-medium">{shipment.pickupLocation.city}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                Destination
              </span>
              <span className="font-medium">{shipment.deliveryLocation.city}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                Assigned vehicle
              </span>
              <span className="font-semibold">
                {vehicle?.registrationNumber ?? "—"}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* SMS OTP Sent to Driver's Mobile Number */}
        {challenge && !isPickupConfirmed && (
          <Card>
            <CardContent className="space-y-2.5 p-5 text-sm">
              <div className="flex items-center gap-2 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                <MessageSquare className="h-4 w-4 text-[#0071E3] dark:text-[#409CFF]" />
                <span>SMS Sent to Your Number ({driver?.mobile})</span>
              </div>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Tell the 4-digit OTP from your SMS during the AI voice call below. Once confirmed, your shipment location tracking starts automatically.
              </p>
              {challenge.isSimulation && challenge.demoHintOtp && (
                <details className="rounded-xl bg-[#F5F5F7] p-3 text-xs text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA]">
                  <summary className="cursor-pointer font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                    Demo Mode: View simulated SMS message
                  </summary>
                  <p className="mt-2 leading-relaxed">
                    {buildDriverSmsMessage({
                      language: challenge.language,
                      trackingId: shipment.trackingId,
                      otp: challenge.demoHintOtp,
                      verificationUrl: `/driver/verify/${token}`,
                    })}
                  </p>
                </details>
              )}
            </CardContent>
          </Card>
        )}

        {/* Primary AI Voice Call Confirmation (Stays mounted after verification so confirmation audio plays uninterrupted) */}
        {challenge && !isRevoked && (
          <AiVoiceCallSimulator
            challengeId={challenge.id}
            trackingId={shipment.trackingId}
            driverName={driver?.fullName ?? "Driver"}
            language={challenge.language}
            warehouseName={warehouse?.name}
            mode="driver"
            isVerified={isPickupConfirmed}
            demoOtpHint={challenge.demoHintOtp}
            onLanguageChange={(lang: DriverLanguage) =>
              changeVerificationLanguage(challenge.id, lang)
            }
            onVerifiedComplete={() => {
              setGpsState("active");
              setGpsMessage("Tracking active.");
            }}
          />
        )}

        {/* Manual Digit Keypad Fallback */}
        {!isOtpVerified && (
          <Card>
            <CardContent className="space-y-4 p-6">
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="mb-3 block text-center text-sm font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
                    Or enter your 4-digit SMS OTP manually
                  </label>
                  <div className="flex justify-center gap-3" onPaste={handlePaste}>
                    {digits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          inputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        disabled={isRevoked}
                        aria-label={`Verification digit ${idx + 1}`}
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                        className="h-14 w-14 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] text-center font-display text-2xl font-bold text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3] dark:border-[#2A2D34] dark:bg-[#23262B] dark:text-[#F5F5F7] dark:focus:border-[#38BDF8] dark:focus:bg-[#1B2438] dark:focus:text-white"
                      />
                    ))}
                  </div>
                </div>

                {feedback && !feedback.ok && (
                  <p className="text-center text-sm font-medium text-[#DC2626]">
                    {feedback.message}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  {challenge && (
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      disabled={isRevoked}
                      onClick={() => resendSmsVerification(challenge.id)}
                    >
                      Resend Code
                    </Button>
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={isRevoked || digits.join("").length < 4}
                  >
                    Verify OTP
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Pickup Confirmation Step (if manual OTP was used) */}
        {isOtpVerified && !isPickupConfirmed && (
          <Card>
            <CardContent className="space-y-4 p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#16865C]" />
              <h2 className="font-display text-xl font-bold">
                Your assignment is verified.
              </h2>
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => void handleConfirmPickup()}
              >
                <PackageCheck className="h-5 w-5" /> Confirm Parcel Pickup
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Active Tracking Confirmation */}
        {isOtpVerified && isPickupConfirmed && (
          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]">
                  <LocateFixed className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold">
                    Location Tracking Active
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    Updated {formatRelativeMinutes(shipment.currentLocation?.updatedAt)}
                  </p>
                </div>
              </div>

              {gpsState !== "idle" && (
                <div className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]">
                  {gpsMessage}
                </div>
              )}

              <Button
                variant="outline"
                size="lg"
                className="w-full"
                disabled={isRevoked}
                onClick={handleEnableTracking}
              >
                <LocateFixed className="h-4 w-4" /> Refresh Device GPS Location
              </Button>

              <div className="flex items-start gap-2 rounded-xl bg-[#F5F5F7] p-3 text-xs text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16865C]" />
                <span>
                  Tracking continues while this browser stays open and stops automatically upon delivery.
                </span>
              </div>

              <Link
                href={`/driver/tracking/${token}`}
                className="block text-center text-sm font-medium text-[#0071E3] hover:underline dark:text-[#409CFF]"
              >
                Open Full Tracking Screen →
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
