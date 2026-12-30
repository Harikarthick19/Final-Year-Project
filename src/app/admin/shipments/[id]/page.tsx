"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MoreHorizontal,
  Navigation,
  PhoneCall,
  RefreshCw,
  Smartphone,
  Truck,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { DynamicLogisticsMap } from "@/components/maps/DynamicLogisticsMap";
import { ReplaceDriverModal } from "@/components/shipments/ReplaceDriverModal";
import { AiVoiceCallSimulator } from "@/components/verification/AiVoiceCallSimulator";
import {
  AdminCallMonitorDialog,
  DeviceStatusBadge,
  DriverPairingModal,
} from "@/components/verification/VoiceConnectAdminControls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, SelectNative } from "@/components/ui/input";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { SHIPMENT_STATUS_LABELS } from "@/config/constants";
import { useMounted } from "@/hooks/useMounted";
import { useVoiceConnectAdmin } from "@/hooks/useVoiceConnectAdmin";
import { formatDateTime, formatTimeOnly } from "@/lib/utils";
import { calculateShipmentEta } from "@/services/etaService";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { ShipmentStatus } from "@/types/logistics";

const PROGRESS_STAGES = [
  { id: "CREATED", label: "Created" },
  { id: "COLLECTED", label: "Collected" },
  { id: "IN_TRANSIT", label: "In Transit" },
  { id: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { id: "DELIVERED", label: "Delivered" },
] as const;

function getStageIndex(status: ShipmentStatus): number {
  switch (status) {
    case "CREATED":
    case "AWAITING_ASSIGNMENT":
    case "DRIVER_ASSIGNED":
    case "OTP_VERIFICATION_PENDING":
    case "VERIFICATION_FAILED":
      return 0;
    case "PICKUP_CONFIRMED":
      return 1;
    case "IN_TRANSIT":
    case "DELAYED":
    case "DRIVER_REPLACEMENT_PENDING":
    case "TRACKING_UNAVAILABLE":
      return 2;
    case "OUT_FOR_DELIVERY":
    case "DELIVERY_FAILED":
      return 3;
    case "DELIVERED":
      return 4;
    default:
      return 0;
  }
}

export default function ShipmentDetailsPage() {
  const mounted = useMounted();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const shipmentId = params.id;

  const shipments = useLogisticsStore((s) => s.shipments);
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const assignments = useLogisticsStore((s) => s.assignments);
  const challenges = useLogisticsStore((s) => s.challenges);
  const voiceCalls = useLogisticsStore((s) => s.voiceCalls);
  const events = useLogisticsStore((s) => s.events);

  const assignDriverAndVehicle = useLogisticsStore(
    (s) => s.assignDriverAndVehicle
  );
  const confirmShipmentPickup = useLogisticsStore(
    (s) => s.confirmShipmentPickup
  );
  const markShipmentDelivered = useLogisticsStore(
    (s) => s.markShipmentDelivered
  );
  const cancelShipment = useLogisticsStore((s) => s.cancelShipment);
  const updateShipment = useLogisticsStore((s) => s.updateShipment);
  const changeVerificationLanguage = useLogisticsStore(
    (s) => s.changeVerificationLanguage
  );

  const [activeTab, setActiveTab] = React.useState<
    "DETAILS" | "VERIFICATION" | "HISTORY"
  >("DETAILS");
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [voicePreviewOpen, setVoicePreviewOpen] = React.useState(false);

  const [assignModalOpen, setAssignModalOpen] = React.useState(false);
  const [replaceModalOpen, setReplaceModalOpen] = React.useState(false);
  const [editModalOpen, setEditModalOpen] = React.useState(false);
  const [cancelModalOpen, setCancelModalOpen] = React.useState(false);

  const [selectedDriverId, setSelectedDriverId] = React.useState("");
  const [selectedVehicleId, setSelectedVehicleId] = React.useState("");
  const [editInstructions, setEditInstructions] = React.useState("");
  const [cancelReason, setCancelReason] = React.useState(
    "Dispatch cancelled prior to delivery"
  );
  const [pairingOpen, setPairingOpen] = React.useState(false);
  const [activeCallId, setActiveCallId] = React.useState<string | null>(null);
  const addToast = useLogisticsStore((s) => s.addToast);
  const voice = useVoiceConnectAdmin(mounted);

  const shipment = shipments.find((s) => s.id === shipmentId);

  if (!mounted) return null;

  if (!shipment) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/shipments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Shipments
        </Link>
        <Card>
          <CardContent className="p-10 text-center text-sm text-[#6E6E73]">
            Shipment not found.
          </CardContent>
        </Card>
      </div>
    );
  }

  const warehouse = warehouses.find((w) => w.id === shipment.warehouseId);
  const currentDriver = drivers.find((d) => d.id === shipment.assignedDriverId);
  const currentVehicle = vehicles.find(
    (v) => v.id === shipment.assignedVehicleId
  );
  const shipmentAssignments = assignments.filter(
    (a) => a.shipmentId === shipment.id
  );
  const latestAssignment = shipmentAssignments[0];
  const latestChallenge = challenges.find(
    (c) => c.assignmentId === latestAssignment?.id
  );
  const latestCall = voiceCalls.find((v) => v.shipmentId === shipment.id);
  const shipmentEvents = events.filter((e) => e.shipmentId === shipment.id);

  const eligibleDrivers = drivers.filter(
    (d) =>
      d.active &&
      d.availability === "AVAILABLE" &&
      !d.currentShipmentId &&
      d.id !== shipment.assignedDriverId
  );
  const availableVehicles = vehicles.filter(
    (v) => v.availability === "AVAILABLE" && !v.currentShipmentId
  );

  const eta = calculateShipmentEta(shipment);
  const stageIdx = getStageIndex(shipment.status);
  const shortNumber = shipment.trackingId.split("-").pop() ?? shipment.trackingId;

  // Contextual Single Primary Action (Section 16)
  const renderPrimaryAction = () => {
    if (
      shipment.status === "CREATED" ||
      shipment.status === "AWAITING_ASSIGNMENT"
    ) {
      return (
        <Button
          variant="primary"
          size="lg"
          onClick={() => {
            setSelectedDriverId(eligibleDrivers[0]?.id ?? "");
            setSelectedVehicleId(availableVehicles[0]?.id ?? "");
            setAssignModalOpen(true);
          }}
        >
          <UserPlus className="h-4 w-4" /> Assign Driver
        </Button>
      );
    }

    if (
      shipment.status === "DRIVER_ASSIGNED" ||
      shipment.status === "OTP_VERIFICATION_PENDING" ||
      shipment.status === "VERIFICATION_FAILED" ||
      shipment.status === "DRIVER_REPLACEMENT_PENDING"
    ) {
      return currentDriver ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="lg"
            onClick={async () => {
              try {
                const call = await voice.initiateCall({
                  driver: currentDriver,
                  shipment,
                  vehicle: currentVehicle ?? null,
                  warehouse: warehouse ?? null,
                });
                setActiveCallId(call.call_id);
              } catch (err) {
                addToast({
                  title: "Pair Driver Mobile Device First",
                  description:
                    err instanceof Error
                      ? err.message
                      : "Connect driver mobile phone before calling",
                  variant: "warning",
                });
                setPairingOpen(true);
              }
            }}
          >
            <PhoneCall className="h-4 w-4" /> Initiate Driver Call
          </Button>
          {latestAssignment && (
            <Link
              href={`/driver/verify/${latestAssignment.trackingToken}`}
              target="_blank"
            >
              <Button variant="outline" size="lg">
                Verify Driver Link
              </Button>
            </Link>
          )}
        </div>
      ) : null;
    }

    if (shipment.status === "PICKUP_CONFIRMED") {
      return (
        <Button
          variant="primary"
          size="lg"
          onClick={() => confirmShipmentPickup(shipment.id)}
        >
          <CheckCircle2 className="h-4 w-4" /> Confirm Pickup
        </Button>
      );
    }

    if (shipment.status === "IN_TRANSIT") {
      return (
        <Button
          variant="primary"
          size="lg"
          onClick={() => router.push("/admin/live-tracking")}
        >
          <Navigation className="h-4 w-4" /> View Live Tracking
        </Button>
      );
    }

    if (shipment.status === "OUT_FOR_DELIVERY" || shipment.status === "DELAYED") {
      return (
        <Button
          variant="success"
          size="lg"
          onClick={() => markShipmentDelivered(shipment.id)}
        >
          <CheckCircle2 className="h-4 w-4" /> Mark as Delivered
        </Button>
      );
    }

    if (shipment.status === "DELIVERED") {
      return (
        <Button
          variant="outline"
          size="lg"
          onClick={() => setActiveTab("HISTORY")}
        >
          View Delivery Summary
        </Button>
      );
    }

    return null;
  };

  return (
    <div className="space-y-6">
      <Link
        href="/admin/shipments"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7]"
      >
        <ArrowLeft className="h-4 w-4" /> Shipments
      </Link>

      {/* Section A — Clean Shipment Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E5E5EA] bg-white p-6 dark:border-[#2A2D34] dark:bg-[#1A1C20]">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[28px] font-bold leading-tight text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
              Shipment #{shortNumber}
            </h1>
            <ShipmentStatusBadge status={shipment.status} />
          </div>
          <p className="text-lg font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
            {shipment.pickupLocation.city} → {shipment.deliveryLocation.city}
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
            <span>
              Current status:{" "}
              <strong className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                {SHIPMENT_STATUS_LABELS[shipment.status]}
              </strong>
            </span>
            <span>
              Expected delivery:{" "}
              <strong className="font-medium tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                {shipment.status === "DELIVERED"
                  ? formatTimeOnly(shipment.deliveredAt)
                  : formatTimeOnly(
                      shipment.revisedEtaAt ?? eta.estimatedArrivalIso
                    )}
              </strong>
            </span>
            <span>
              Remaining distance:{" "}
              <strong className="font-medium tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                {shipment.status === "DELIVERED"
                  ? "0 km"
                  : `${eta.remainingDistanceKm} km`}
              </strong>
            </span>
          </div>
        </div>

        {/* Single Contextual Primary Action + Contextual Menu */}
        <div className="relative flex items-center gap-2.5">
          {renderPrimaryAction()}

          <Button
            variant="outline"
            size="icon"
            className="h-12 w-12"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="More shipment actions"
          >
            <MoreHorizontal className="h-5 w-5" />
          </Button>

          {menuOpen && (
            <div className="absolute right-0 top-14 z-30 w-56 rounded-xl border border-[#E5E5EA] bg-white p-1.5 shadow-xl dark:border-[#2A2D34] dark:bg-[#1A1C20]">
              {shipment.assignedDriverId &&
                shipment.status !== "DELIVERED" &&
                shipment.status !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setReplaceModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F5F5F7] dark:hover:bg-[#23262B]"
                  >
                    <RefreshCw className="h-4 w-4" /> Replace Driver
                  </button>
                )}

              {shipment.status !== "DELIVERED" &&
                shipment.status !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      markShipmentDelivered(shipment.id);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F5F5F7] dark:hover:bg-[#23262B]"
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#16865C]" /> Mark as Delivered
                  </button>
                )}

              <Link
                href={`/track/${shipment.trackingId}`}
                target="_blank"
                onClick={() => setMenuOpen(false)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F5F5F7] dark:hover:bg-[#23262B]"
              >
                <ExternalLink className="h-4 w-4" /> Customer Tracking Page
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setEditInstructions(shipment.specialInstructions);
                  setEditModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-[#F5F5F7] dark:hover:bg-[#23262B]"
              >
                Edit Delivery Notes
              </button>

              {shipment.status !== "DELIVERED" &&
                shipment.status !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setCancelModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-[#DC2626] hover:bg-red-50 dark:text-[#F87171] dark:hover:bg-red-950/30"
                  >
                    Cancel Shipment
                  </button>
                )}
            </div>
          )}
        </div>
      </div>

      {/* Section B — Shipment Progress (Horizontal desktop / Vertical mobile) */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            {PROGRESS_STAGES.map((st, idx) => {
              const completed =
                idx < stageIdx || shipment.status === "DELIVERED";
              const current =
                idx === stageIdx && shipment.status !== "DELIVERED";
              return (
                <React.Fragment key={st.id}>
                  <div className="flex items-center gap-3 md:flex-col md:items-start md:gap-2">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                        completed
                          ? "bg-[#16865C] text-white dark:bg-[#34D399] dark:text-[#101114]"
                          : current
                          ? "bg-[#0071E3] text-white ring-4 ring-[#0071E3]/20 dark:bg-[#409CFF] dark:text-[#101114]"
                          : "bg-[#E5E5EA] text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA]"
                      }`}
                    >
                      {completed ? <Check className="h-4 w-4" /> : idx + 1}
                    </div>
                    <div>
                      <p
                        className={`text-sm font-semibold ${
                          completed || current
                            ? "text-[#1D1D1F] dark:text-[#F5F5F7]"
                            : "text-[#6E6E73] dark:text-[#A1A1AA]"
                        }`}
                      >
                        {st.label}
                      </p>
                      <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                        {idx === 0
                          ? formatTimeOnly(shipment.createdAt)
                          : idx === 4 && shipment.deliveredAt
                          ? formatTimeOnly(shipment.deliveredAt)
                          : current
                          ? "In progress"
                          : completed
                          ? "Done"
                          : "Upcoming"}
                      </p>
                    </div>
                  </div>
                  {idx < PROGRESS_STAGES.length - 1 && (
                    <div
                      className={`hidden h-0.5 flex-1 md:block ${
                        idx < stageIdx
                          ? "bg-[#16865C] dark:bg-[#34D399]"
                          : "bg-[#E5E5EA] dark:bg-[#2A2D34]"
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Section C — Primary Visual: Live Shipment Map */}
      <DynamicLogisticsMap
        shipments={[shipment]}
        warehouses={warehouse ? [warehouse] : []}
        selectedShipmentId={shipment.id}
        heightClass="h-[480px]"
        showBottomBar
      />

      {/* Section D — Clean Driver & Vehicle Cards */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
            <CardTitle className="flex items-center gap-2">
              Driver
              {currentDriver && (
                <DeviceStatusBadge
                  status={voice.driverStatuses[currentDriver.id]?.connection_status}
                />
              )}
            </CardTitle>
            <div className="flex flex-wrap gap-1.5">
              {currentDriver && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPairingOpen(true)}
                >
                  <Smartphone className="h-3.5 w-3.5 text-[#0071E3]" /> Pair Device
                </Button>
              )}
              {shipment.assignedDriverId &&
                shipment.status !== "DELIVERED" &&
                shipment.status !== "CANCELLED" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReplaceModalOpen(true)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Replace Driver
                  </Button>
                )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {currentDriver ? (
              <>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Name</span>
                  <Link
                    href={`/admin/drivers/${currentDriver.id}`}
                    className="font-semibold text-[#0071E3] hover:underline dark:text-[#409CFF]"
                  >
                    {currentDriver.fullName}
                  </Link>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                    Mobile number
                  </span>
                  <span className="font-medium">{currentDriver.mobile}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                    Preferred language
                  </span>
                  <span className="font-medium">
                    {currentDriver.preferredLanguage}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                    Verification status
                  </span>
                  <span className="font-semibold">
                    {latestChallenge?.status === "VERIFIED"
                      ? "Verified"
                      : latestChallenge?.status === "FAILED"
                      ? "Failed"
                      : "Waiting for confirmation"}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-[#6E6E73] dark:text-[#A1A1AA]">
                No driver assigned yet.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              <Truck className="h-4.5 w-4.5 text-[#0071E3] dark:text-[#409CFF]" />
              Vehicle
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {currentVehicle ? (
              <>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                    Registration number
                  </span>
                  <Link
                    href={`/admin/vehicles/${currentVehicle.id}`}
                    className="font-semibold text-[#0071E3] hover:underline dark:text-[#409CFF]"
                  >
                    {currentVehicle.registrationNumber}
                  </Link>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                    Vehicle type
                  </span>
                  <span className="font-medium">
                    {currentVehicle.vehicleType}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                    Current assignment
                  </span>
                  <span className="font-medium">{shipment.trackingId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                    Vehicle status
                  </span>
                  <span className="font-medium capitalize">
                    {currentVehicle.availability.replace(/_/g, " ").toLowerCase()}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-[#6E6E73] dark:text-[#A1A1AA]">
                No vehicle assigned yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Section E — Tabbed Additional Information (Only active tab shown) */}
      <Card>
        <div className="flex border-b border-[#E5E5EA] px-6 pt-3 dark:border-[#2A2D34]">
          {(
            [
              { id: "DETAILS", label: "Shipment Details" },
              { id: "VERIFICATION", label: "Verification" },
              { id: "HISTORY", label: "History" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                activeTab === t.id
                  ? "border-[#0071E3] text-[#0071E3] dark:border-[#409CFF] dark:text-[#409CFF]"
                  : "border-transparent text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1AA]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <CardContent className="p-6">
          {activeTab === "DETAILS" && (
            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Parcel
                </span>
                <p className="mt-1 font-medium">
                  {shipment.parcelCategory} • {shipment.parcelQuantity} units ({shipment.parcelWeightKg} kg)
                </p>
              </div>
              <div>
                <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Customer
                </span>
                <p className="mt-1 font-medium">
                  {shipment.customer.name} ({shipment.customer.mobile})
                </p>
              </div>
              <div>
                <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Pickup Warehouse
                </span>
                <p className="mt-1 font-medium">
                  {warehouse?.name} — {shipment.pickupLocation.address}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Delivery Destination
                </span>
                <p className="mt-1 font-medium">
                  {shipment.deliveryLocation.address}
                </p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Delivery Instructions
                </span>
                <p className="mt-1 font-medium">
                  {shipment.specialInstructions || "Standard warehouse delivery"}
                </p>
              </div>
            </div>
          )}

          {activeTab === "VERIFICATION" && (
            <div className="space-y-4 text-sm">
              {latestChallenge ? (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
                      <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                        Voice Call Status
                      </span>
                      <p className="mt-1 font-semibold">
                        {latestCall?.callStatus === "ANSWERED" ||
                        latestCall?.callStatus === "COMPLETED"
                          ? `Answered (${latestChallenge.language})`
                          : latestCall?.callStatus ?? "Pending"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
                      <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                        SMS Status
                      </span>
                      <p className="mt-1 font-semibold">
                        {latestCall?.smsDeliveryStatus === "DELIVERED"
                          ? "Delivered to driver"
                          : "Sent"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
                      <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                        Driver Confirmation
                      </span>
                      <p className="mt-1 font-semibold">
                        {latestChallenge.pickupConfirmed
                          ? "Confirmed"
                          : latestChallenge.status === "VERIFIED"
                          ? "Verified"
                          : "Awaiting confirmation"}
                      </p>
                    </div>
                  </div>

                  {latestCall && (
                    <div className="rounded-xl border border-[#E5E5EA] p-4 dark:border-[#2A2D34]">
                      <button
                        type="button"
                        onClick={() => setVoicePreviewOpen((v) => !v)}
                        className="flex w-full items-center justify-between text-left text-sm font-medium"
                      >
                        <span>AI Voice Preview ({latestCall.language})</span>
                        {voicePreviewOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      {voicePreviewOpen && (
                        <div className="mt-3">
                          <AiVoiceCallSimulator
                            challengeId={latestChallenge.id}
                            trackingId={shipment.trackingId}
                            driverName={currentDriver?.fullName ?? "Driver"}
                            language={latestChallenge.language}
                            warehouseName={warehouse?.name}
                            mode="preview"
                            isVerified={latestChallenge.status === "VERIFIED"}
                            demoOtpHint={latestChallenge.demoHintOtp}
                            onLanguageChange={(lang) =>
                              changeVerificationLanguage(latestChallenge.id, lang)
                            }
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[#6E6E73] dark:text-[#A1A1AA]">
                  Driver verification starts once a driver is assigned.
                </p>
              )}
            </div>
          )}

          {activeTab === "HISTORY" && (
            <div className="space-y-4">
              {shipmentEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-start justify-between gap-4 border-b border-[#E5E5EA] pb-3.5 text-sm last:border-0 last:pb-0 dark:border-[#2A2D34]"
                >
                  <div>
                    <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {evt.title}
                    </p>
                    <p className="mt-0.5 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                      {evt.description}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs tabular-nums text-[#6E6E73] dark:text-[#A1A1AA]">
                    {formatDateTime(evt.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Replace Driver 3-Step Modal */}
      <ReplaceDriverModal
        open={replaceModalOpen}
        onOpenChange={setReplaceModalOpen}
        shipmentId={shipment.id}
      />

      {/* Assign Driver & Vehicle Dialog */}
      <Dialog open={assignModalOpen} onOpenChange={setAssignModalOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Assign Driver & Vehicle</DialogTitle>
            <DialogDescription>
              The driver will automatically receive a verification call and SMS link.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div>
              <label className="mb-1.5 block font-medium">Available Driver</label>
              <SelectNative
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
              >
                {eligibleDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} ({d.preferredLanguage})
                  </option>
                ))}
              </SelectNative>
            </div>
            <div>
              <label className="mb-1.5 block font-medium">Available Vehicle</label>
              <SelectNative
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
              >
                {availableVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} — {v.vehicleType}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAssignModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!selectedDriverId || !selectedVehicleId}
                onClick={() => {
                  assignDriverAndVehicle(shipment.id, {
                    driverId: selectedDriverId,
                    vehicleId: selectedVehicleId,
                  });
                  setAssignModalOpen(false);
                }}
              >
                <UserCheck className="h-4 w-4" /> Assign & Verify
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Notes Dialog */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Edit Delivery Instructions</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <Input
              value={editInstructions}
              onChange={(e) => setEditInstructions(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  updateShipment(shipment.id, {
                    specialInstructions: editInstructions,
                  });
                  setEditModalOpen(false);
                }}
              >
                Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Dialog */}
      <Dialog open={cancelModalOpen} onOpenChange={setCancelModalOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Cancel {shipment.trackingId}?</DialogTitle>
            <DialogDescription>
              Any assigned driver and vehicle will be released back to available status.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <Input
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Cancellation reason"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelModalOpen(false)}>
                Keep Shipment
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  cancelShipment(shipment.id, cancelReason);
                  setCancelModalOpen(false);
                }}
              >
                Cancel Shipment
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <DriverPairingModal
        open={pairingOpen}
        onOpenChange={setPairingOpen}
        driver={currentDriver ?? null}
        vehicle={currentVehicle ?? null}
        deviceStatus={
          currentDriver ? voice.driverStatuses[currentDriver.id] : null
        }
        networkInfo={voice.networkInfo}
        wsConnected={voice.wsConnected}
        onCreatePairing={voice.createPairing}
        onDisconnect={voice.disconnectDevice}
        onTestCall={async (drv) => {
          const call = await voice.initiateCall({
            driver: drv,
            shipment,
            vehicle: currentVehicle ?? null,
            warehouse: warehouse ?? null,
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
          if (!currentDriver) return;
          const next = await voice.initiateCall({
            driver: currentDriver,
            shipment,
            vehicle: currentVehicle ?? null,
            warehouse: warehouse ?? null,
          });
          setActiveCallId(next.call_id);
        }}
        onResendCode={voice.resendPickupCode}
      />
    </div>
  );
}
