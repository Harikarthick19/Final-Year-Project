"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  PhoneCall,
  Search,
  ShieldCheck,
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
import { adminVoiceFetch } from "@/lib/voiceConnectClient";
import { useLogisticsStore } from "@/stores/logisticsStore";

interface ReplaceDriverModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shipmentId: string;
}

export function ReplaceDriverModal({
  open,
  onOpenChange,
  shipmentId,
}: ReplaceDriverModalProps) {
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const assignments = useLogisticsStore((s) => s.assignments);
  const challenges = useLogisticsStore((s) => s.challenges);
  const reassignDriver = useLogisticsStore((s) => s.reassignDriver);

  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [search, setSearch] = React.useState("");
  const [selectedDriverId, setSelectedDriverId] = React.useState("");
  const [reason, setReason] = React.useState(
    "Driver shift duty hours completed on route"
  );
  const [handoverToken, setHandoverToken] = React.useState<string | null>(null);
  const [handoverChallengeId, setHandoverChallengeId] = React.useState<
    string | null
  >(null);

  const shipment = shipments.find((s) => s.id === shipmentId);
  const currentDriver = drivers.find(
    (d) => d.id === shipment?.assignedDriverId
  );
  const vehicle = vehicles.find((v) => v.id === shipment?.assignedVehicleId);

  const eligibleDrivers = drivers.filter(
    (d) =>
      d.active &&
      d.availability === "AVAILABLE" &&
      !d.currentShipmentId &&
      d.id !== shipment?.assignedDriverId &&
      (search.trim()
        ? d.fullName.toLowerCase().includes(search.toLowerCase()) ||
          d.preferredLanguage.toLowerCase().includes(search.toLowerCase())
        : true)
  );

  const activeChallenge = handoverChallengeId
    ? challenges.find((c) => c.id === handoverChallengeId)
    : undefined;
  const isVerified = activeChallenge?.status === "VERIFIED";

  const resetAndClose = () => {
    setStep(1);
    setSearch("");
    setSelectedDriverId("");
    setHandoverToken(null);
    setHandoverChallengeId(null);
    onOpenChange(false);
  };

  if (!shipment) return null;

  const newDriver = drivers.find((d) => d.id === selectedDriverId);

  const handleStartVerification = () => {
    if (!selectedDriverId || !reason.trim()) return;
    const prevDriverId = shipment.assignedDriverId;
    const res = reassignDriver(shipment.id, {
      newDriverId: selectedDriverId,
      reason: reason.trim(),
    });
    if (res.ok && prevDriverId) {
      void adminVoiceFetch("/api/voice-connect/reassign", {
        method: "POST",
        body: JSON.stringify({
          shipment_id: shipment.id,
          previous_driver_id: prevDriverId,
          reason: reason.trim(),
        }),
      }).catch(() => {});
    }
    if (res.ok) {
      setHandoverToken(res.trackingToken ?? null);
      setHandoverChallengeId(res.challengeId ?? null);
      setStep(3);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetAndClose();
        else onOpenChange(true);
      }}
    >
      <DialogContent className="max-w-lg rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Replace Driver — Step {step} of 3</DialogTitle>
          <DialogDescription>
            {step === 1 && "Review current assignment details."}
            {step === 2 && "Select an available replacement driver."}
            {step === 3 && "Verify the replacement driver to continue tracking."}
          </DialogDescription>
        </DialogHeader>

        {/* Step 1 — Current Assignment */}
        {step === 1 && (
          <div className="space-y-4 text-sm">
            <div className="space-y-2.5 rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <div className="flex justify-between">
                <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                  Current driver
                </span>
                <span className="font-semibold">
                  {currentDriver?.fullName ?? "Unassigned"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                  Vehicle
                </span>
                <span className="font-semibold">
                  {vehicle?.registrationNumber ?? "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                  Shipment
                </span>
                <span className="font-semibold">{shipment.trackingId}</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/6 p-3.5 text-sm text-[#1D1D1F] dark:border-[#409CFF]/30 dark:bg-[#409CFF]/10 dark:text-[#F5F5F7]">
              The shipment and vehicle will remain unchanged.
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={resetAndClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  if (!selectedDriverId && eligibleDrivers[0]) {
                    setSelectedDriverId(eligibleDrivers[0].id);
                  }
                  setStep(2);
                }}
              >
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 2 — Select New Driver */}
        {step === 2 && (
          <div className="space-y-4 text-sm">
            <div className="relative">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#6E6E73]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search available drivers by name or language..."
                className="pl-10"
              />
            </div>

            <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
              {eligibleDrivers.map((d) => {
                const selected = selectedDriverId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDriverId(d.id)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      selected
                        ? "border-[#0071E3] bg-[#0071E3]/8 ring-1 ring-[#0071E3] dark:border-[#409CFF]"
                        : "border-[#E5E5EA] hover:bg-[#F5F5F7] dark:border-[#2A2D34] dark:hover:bg-[#23262B]"
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {d.fullName}
                      </p>
                      <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                        {d.mobile} • {d.preferredLanguage}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]">
                      Available
                    </span>
                  </button>
                );
              })}
              {eligibleDrivers.length === 0 && (
                <p className="py-6 text-center text-sm text-[#6E6E73]">
                  No eligible available drivers found.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Reason for replacement
              </label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter handover reason"
              />
            </div>

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button
                variant="primary"
                disabled={!selectedDriverId || !reason.trim()}
                onClick={handleStartVerification}
              >
                Verify Replacement <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 3 — Verify Replacement */}
        {step === 3 && (
          <div className="space-y-4 text-sm">
            <div className="space-y-3 rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16865C] dark:text-[#34D399]" />
                <span>
                  Automated {newDriver?.preferredLanguage ?? "voice"} call initiated to{" "}
                  <strong>{newDriver?.fullName}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16865C] dark:text-[#34D399]" />
                <span>SMS verification link sent</span>
              </div>
              <div className="flex items-center gap-3">
                {isVerified ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16865C] dark:text-[#34D399]" />
                ) : (
                  <PhoneCall className="h-5 w-5 shrink-0 animate-pulse text-[#0071E3] dark:text-[#409CFF]" />
                )}
                <span>
                  {isVerified
                    ? "Verification successful — previous driver access revoked"
                    : "Waiting for driver confirmation"}
                </span>
              </div>
            </div>

            {isVerified ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-[#16865C] dark:border-[#34D399]/30 dark:bg-[#34D399]/10 dark:text-[#34D399]">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldCheck className="h-5 w-5" />
                  Driver successfully replaced. Shipment tracking continues.
                </div>
              </div>
            ) : (
              handoverToken && (
                <div className="flex items-center justify-between rounded-xl border border-[#E5E5EA] p-3.5 dark:border-[#2A2D34]">
                  <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    Driver mobile verification link ready
                  </span>
                  <Link
                    href={`/driver/verify/${
                      assignments.find((a) => a.trackingToken === handoverToken)
                        ?.trackingToken ?? handoverToken
                    }`}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-sm font-medium text-[#0071E3] hover:underline dark:text-[#409CFF]"
                  >
                    Open Driver Screen <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )
            )}

            <div className="flex justify-end pt-2">
              <Button variant="primary" onClick={resetAndClose}>
                Done
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
