"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  LocateFixed,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { requestBrowserGpsFix } from "@/adapters/gpsSourceAdapter";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { BRAND_CONFIG } from "@/config/brand";
import { useMounted } from "@/hooks/useMounted";
import { formatRelativeMinutes } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function DriverTrackingMobilePage() {
  const mounted = useMounted();
  const params = useParams<{ token: string }>();
  const token = params.token;

  const assignments = useLogisticsStore((s) => s.assignments);
  const shipments = useLogisticsStore((s) => s.shipments);
  const grantLocationConsent = useLogisticsStore((s) => s.grantLocationConsent);
  const denyLocationConsent = useLogisticsStore((s) => s.denyLocationConsent);
  const submitDriverLocation = useLogisticsStore((s) => s.submitDriverLocation);
  const markShipmentDelivered = useLogisticsStore((s) => s.markShipmentDelivered);

  const [status, setStatus] = React.useState<
    "idle" | "waiting" | "active" | "denied" | "unavailable" | "stopped"
  >("idle");
  const [statusText, setStatusText] = React.useState("");
  const [tabHiddenWarn, setTabHiddenWarn] = React.useState(false);

  React.useEffect(() => {
    const onVis = () => {
      if (document.hidden && status === "active") {
        setTabHiddenWarn(true);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [status]);

  if (!mounted) return null;

  const assignment = assignments.find((a) => a.trackingToken === token);
  const shipment = assignment
    ? shipments.find((s) => s.id === assignment.shipmentId)
    : undefined;

  if (!assignment || !shipment) {
    return (
      <div className="relative min-h-screen p-6 text-center text-sm text-[#526075] dark:text-[#94A3B8]">
        <SpatialBackdrop />
        Tracking link not found.
      </div>
    );
  }

  const isRevoked =
    assignment.status === "REVOKED" || assignment.status === "REPLACED";
  const isDone =
    shipment.status === "DELIVERED" || shipment.status === "CANCELLED";

  const handleEnable = async () => {
    setStatus("waiting");
    setStatusText("Waiting for location...");
    const result = await requestBrowserGpsFix();
    if (!result.ok) {
      if (result.reason === "PERMISSION_DENIED") {
        denyLocationConsent(token, result.message);
        setStatus("denied");
        setStatusText("Location permission denied");
      } else {
        setStatus("unavailable");
        setStatusText("Connection unavailable");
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
      setStatus("active");
      setStatusText("Tracking active");
    } else {
      setStatus("unavailable");
      setStatusText(submitRes.message);
    }
  };

  return (
    <div className="relative min-h-screen px-4 py-6">
      <SpatialBackdrop />
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] text-white shadow-md">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-base font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {BRAND_CONFIG.productName}
            </p>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              Shipment Tracking
            </p>
          </div>
        </div>

        <Card>
          <CardContent className="space-y-5 p-6">
            <div className="flex items-center justify-between">
              <span className="font-display text-lg font-bold">
                {shipment.trackingId}
              </span>
              <ShipmentStatusBadge status={shipment.status} />
            </div>

            <p className="text-base font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
              {shipment.pickupLocation.city} → {shipment.deliveryLocation.city}
            </p>

            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
              Allow location access so the company can track this shipment during delivery.
            </p>

            {status !== "idle" && (
              <div
                className={`rounded-xl p-3.5 text-sm font-medium ${
                  status === "active"
                    ? "bg-emerald-50 text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]"
                    : status === "waiting"
                    ? "bg-blue-50 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]"
                    : "bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]"
                }`}
              >
                {statusText}
              </div>
            )}

            <div className="space-y-3">
              <Button
                variant="primary"
                size="lg"
                className="w-full"
                disabled={isRevoked || isDone || assignment.status !== "ACTIVE"}
                onClick={handleEnable}
              >
                <LocateFixed className="h-5 w-5" /> Enable Shipment Tracking
              </Button>

              {status === "active" && (
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full"
                  onClick={() => {
                    denyLocationConsent(token, "Driver stopped location sharing");
                    setStatus("stopped");
                    setStatusText("Location sharing stopped by driver.");
                  }}
                >
                  Stop Sharing Location
                </Button>
              )}

              {tabHiddenWarn && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-3 text-xs text-amber-200">
                  Browser tab was hidden or phone locked — browser GPS pauses in background. Keep this page active or use vehicle hardware GPS.
                </div>
              )}

              {!isDone && assignment.status === "ACTIVE" && (
                <Button
                  variant="success"
                  size="lg"
                  className="w-full"
                  onClick={() => markShipmentDelivered(shipment.id)}
                >
                  <CheckCircle2 className="h-5 w-5" /> Mark as Delivered
                </Button>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-[#F5F5F7] p-3.5 text-xs text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16865C]" />
              <span>
                Last updated: {formatRelativeMinutes(shipment.currentLocation?.updatedAt)}. Browser tracking only runs while this page remains open.
              </span>
            </div>

            <Link
              href={`/driver/verify/${token}`}
              className="block text-center text-sm font-medium text-[#0071E3] hover:underline dark:text-[#409CFF]"
            >
              ← Back to Verification
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
