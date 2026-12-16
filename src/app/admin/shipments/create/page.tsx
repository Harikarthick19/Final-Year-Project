"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  Package,
  Truck,
  UserCheck,
} from "lucide-react";
import { DynamicLogisticsMap } from "@/components/maps/DynamicLogisticsMap";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, SelectNative, Textarea } from "@/components/ui/input";
import {
  INDIA_STATES_AND_CITIES,
  findIndiaCity,
  getCitiesForState,
} from "@/config/indiaLocations";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { ParcelCategory, Shipment, ShipmentPriority } from "@/types/logistics";

function defaultDate(): string {
  return new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10);
}

export default function CreateShipmentWizardPage() {
  const mounted = useMounted();
  const warehouses = useLogisticsStore((s) => s.warehouses);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const createShipment = useLogisticsStore((s) => s.createShipment);

  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [createdResult, setCreatedResult] = React.useState<{
    shipment: Shipment;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);

  // Preserved wizard form state across steps
  const [orderId, setOrderId] = React.useState(
    () => `ORD-TN-${Math.floor(85000 + Math.random() * 9000)}`
  );
  const [parcelDescription, setParcelDescription] =
    React.useState<ParcelCategory>("Industrial Machinery");
  const [quantity, setQuantity] = React.useState(6);
  const [weightKg, setWeightKg] = React.useState(220);
  const [priority, setPriority] = React.useState<ShipmentPriority>("EXPRESS");
  const [customerName, setCustomerName] = React.useState("Kaveri Precision Components");
  const [customerMobile, setCustomerMobile] = React.useState("+91 98405 11223");

  const [warehouseId, setWarehouseId] = React.useState(
    warehouses[0]?.id ?? "WH-CHN-01"
  );
  const [deliveryState, setDeliveryState] = React.useState("Karnataka");
  const [deliveryCity, setDeliveryCity] = React.useState("Bengaluru");
  const [deliveryAddress, setDeliveryAddress] = React.useState(
    findIndiaCity("Karnataka", "Bengaluru")?.sampleAddress ??
      "Peenya Industrial Area Phase II, Bengaluru, Karnataka"
  );
  const [deliveryDate, setDeliveryDate] = React.useState(defaultDate);
  const [deliveryTime, setDeliveryTime] = React.useState("18:30");
  const [notes, setNotes] = React.useState(
    "Confirm parcel seal at loading bay before departure."
  );

  const eligibleDrivers = drivers.filter(
    (d) => d.active && d.availability === "AVAILABLE" && !d.currentShipmentId
  );
  const availableVehicles = vehicles.filter(
    (v) => v.availability === "AVAILABLE" && !v.currentShipmentId
  );

  const [selectedDriverId, setSelectedDriverId] = React.useState<string>(
    eligibleDrivers[0]?.id ?? ""
  );
  const [selectedVehicleId, setSelectedVehicleId] = React.useState<string>(
    availableVehicles[0]?.id ?? ""
  );

  if (!mounted) return null;

  const selectedWh =
    warehouses.find((w) => w.id === warehouseId) ?? warehouses[0]!;
  const stateCities = getCitiesForState(deliveryState);
  const destCoord = findIndiaCity(deliveryState, deliveryCity) ??
    stateCities[0] ?? { lat: 12.9716, lng: 77.5946 };
  const selectedDriver = drivers.find((d) => d.id === selectedDriverId);
  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  const expectedIso = new Date(`${deliveryDate}T${deliveryTime}:00`).toISOString();

  // Live preview shipment object for Step 2 route map
  const previewShipment: Shipment = {
    id: "preview",
    organizationId: "org",
    orderId,
    trackingId: "Route Preview",
    customer: { id: "c", name: customerName, mobile: customerMobile },
    warehouseId: selectedWh.id,
    pickupLocation: {
      lat: selectedWh.lat,
      lng: selectedWh.lng,
      address: selectedWh.address,
      city: selectedWh.city,
      state: "Tamil Nadu",
    },
    deliveryLocation: {
      lat: destCoord.lat,
      lng: destCoord.lng,
      address: deliveryAddress,
      city: deliveryCity,
      state: "Tamil Nadu",
    },
    parcelCategory: parcelDescription,
    parcelQuantity: quantity,
    parcelWeightKg: weightKg,
    priority,
    status: "CREATED",
    scheduledDispatchAt: new Date().toISOString(),
    expectedDeliveryAt: expectedIso,
    revisedEtaAt: null,
    deliveredAt: null,
    assignedDriverId: null,
    assignedVehicleId: null,
    activeAssignmentId: null,
    specialInstructions: notes,
    routeProgress: 0,
    routeWaypoints: [
      { lat: selectedWh.lat, lng: selectedWh.lng },
      { lat: destCoord.lat, lng: destCoord.lng },
    ],
    currentLocation: null,
    delayReason: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const handleConfirmCreate = () => {
    const res = createShipment({
      orderId: orderId.trim(),
      customerName: customerName.trim(),
      customerMobile: customerMobile.trim(),
      warehouseId: selectedWh.id,
      pickupAddress: selectedWh.address,
      pickupCity: selectedWh.city,
      pickupState: selectedWh.state,
      pickupLat: selectedWh.lat,
      pickupLng: selectedWh.lng,
      deliveryAddress: deliveryAddress.trim(),
      deliveryCity,
      deliveryState,
      deliveryLat: destCoord.lat,
      deliveryLng: destCoord.lng,
      parcelCategory: parcelDescription,
      parcelQuantity: quantity,
      parcelWeightKg: weightKg,
      priority,
      scheduledDispatchAt: new Date().toISOString(),
      expectedDeliveryAt: expectedIso,
      assignedDriverId: selectedDriverId || null,
      assignedVehicleId: selectedVehicleId || null,
      specialInstructions: notes,
    });
    setCreatedResult({ shipment: res.shipment });
  };

  const handleCopyId = async () => {
    if (!createdResult) return;
    await navigator.clipboard?.writeText(createdResult.shipment.trackingId).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Success Confirmation Screen
  if (createdResult) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Shipment Created
          </h1>
          <p className="mt-2 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
            {selectedDriver
              ? `Voice call and SMS verification have been sent to ${selectedDriver.fullName}.`
              : "Shipment is queued and ready for driver assignment."}
          </p>

          <div className="mx-auto mt-6 max-w-sm rounded-2xl bg-[#F5F5F7] p-5 dark:bg-[#23262B]">
            <span className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
              Shipment Tracking ID
            </span>
            <p className="mt-1 font-display text-2xl font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {createdResult.shipment.trackingId}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button variant="outline" size="default" onClick={handleCopyId}>
              <Copy className="h-4 w-4" />
              {copied ? "Copied!" : "Copy Tracking ID"}
            </Button>
            <Link href={`/admin/shipments/${createdResult.shipment.id}`}>
              <Button variant="primary" size="default">
                View Shipment
              </Button>
            </Link>
            <Link
              href={`/track/${createdResult.shipment.trackingId}`}
              target="_blank"
            >
              <Button variant="outline" size="default">
                Open Customer Tracking <ExternalLink className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const wizardSteps = [
    { num: 1, label: "Parcel & Customer", icon: Package },
    { num: 2, label: "Pickup & Delivery", icon: MapPin },
    { num: 3, label: "Driver & Vehicle", icon: Truck },
    { num: 4, label: "Review & Confirm", icon: UserCheck },
  ] as const;

  const canAdvanceStep1 =
    orderId.trim().length >= 3 &&
    customerName.trim().length >= 2 &&
    customerMobile.trim().length >= 8;
  const canAdvanceStep2 =
    deliveryAddress.trim().length >= 4 && Boolean(deliveryDate);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          href="/admin/shipments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Shipments
        </Link>
        <h1 className="mt-2 font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
          New Shipment
        </h1>
        <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
          Follow the four steps below to register a parcel and verify its driver.
        </p>
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {wizardSteps.map((s) => {
          const done = step > s.num;
          const current = step === s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => s.num < step && setStep(s.num)}
              className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-sm transition ${
                current
                  ? "border-[#0071E3] bg-white font-semibold text-[#1D1D1F] shadow-xs dark:border-[#409CFF] dark:bg-[#1A1C20] dark:text-[#F5F5F7]"
                  : done
                  ? "border-[#E5E5EA] bg-white text-[#16865C] dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#34D399]"
                  : "border-transparent bg-white/50 text-[#6E6E73] dark:bg-[#1A1C20]/40 dark:text-[#A1A1AA]"
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  done
                    ? "bg-[#16865C] text-white"
                    : current
                    ? "bg-[#0071E3] text-white dark:bg-[#409CFF] dark:text-[#101114]"
                    : "bg-[#E5E5EA] text-[#6E6E73] dark:bg-[#23262B]"
                }`}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : s.num}
              </span>
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* Step 1 — Parcel & Customer */}
      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Step 1 — Parcel & Customer</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Order ID *</label>
              <Input value={orderId} onChange={(e) => setOrderId(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Parcel Description
              </label>
              <SelectNative
                value={parcelDescription}
                onChange={(e) =>
                  setParcelDescription(e.target.value as ParcelCategory)
                }
              >
                <option value="Industrial Machinery">Industrial Machinery</option>
                <option value="Electronics">Electronics</option>
                <option value="Pharmaceuticals">Pharmaceuticals</option>
                <option value="Automotive Parts">Automotive Parts</option>
                <option value="Retail Consumer Goods">Retail Consumer Goods</option>
                <option value="Cold Chain Freight">Cold Chain Freight</option>
              </SelectNative>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Quantity</label>
              <Input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Weight (kg)</label>
                <Input
                  type="number"
                  min={1}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Math.max(1, Number(e.target.value)))}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Priority</label>
                <SelectNative
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ShipmentPriority)}
                >
                  <option value="STANDARD">Standard</option>
                  <option value="EXPRESS">Express</option>
                  <option value="CRITICAL">Urgent</option>
                </SelectNative>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Customer Name *
              </label>
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Customer Mobile Number *
              </label>
              <Input
                value={customerMobile}
                onChange={(e) => setCustomerMobile(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2 — Pickup & Delivery */}
      {step === 2 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Step 2 — Pickup & Delivery</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Pickup Warehouse
                </label>
                <SelectNative
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.city})
                    </option>
                  ))}
                </SelectNative>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Destination State
                  </label>
                  <SelectNative
                    value={deliveryState}
                    onChange={(e) => {
                      const nextState = e.target.value;
                      setDeliveryState(nextState);
                      const cities = getCitiesForState(nextState);
                      if (cities[0]) {
                        setDeliveryCity(cities[0].city);
                        setDeliveryAddress(cities[0].sampleAddress);
                      }
                    }}
                  >
                    {INDIA_STATES_AND_CITIES.map((group) => (
                      <option key={group.state} value={group.state}>
                        {group.state}
                      </option>
                    ))}
                  </SelectNative>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Destination City
                  </label>
                  <SelectNative
                    value={deliveryCity}
                    onChange={(e) => {
                      const city = e.target.value;
                      setDeliveryCity(city);
                      const info = findIndiaCity(deliveryState, city);
                      if (info) {
                        setDeliveryAddress(info.sampleAddress);
                      }
                    }}
                  >
                    {stateCities.map((c) => (
                      <option key={c.city} value={c.city}>
                        {c.city}
                      </option>
                    ))}
                  </SelectNative>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Delivery Address *
                </label>
                <Input
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Expected Delivery Date
                  </label>
                  <Input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">
                    Expected Time
                  </label>
                  <Input
                    type="time"
                    value={deliveryTime}
                    onChange={(e) => setDeliveryTime(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Delivery Notes
                </label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="pb-2">
              <CardTitle>Route Preview</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-2">
              <DynamicLogisticsMap
                shipments={[previewShipment]}
                warehouses={[selectedWh]}
                selectedShipmentId="preview"
                heightClass="h-[360px]"
                showControls={false}
              />
              <p className="mt-3 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                {selectedWh.city}, {selectedWh.state} → {deliveryCity}, {deliveryState}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 3 — Assign Driver & Vehicle */}
      {step === 3 && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Select Driver ({eligibleDrivers.length} available)</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {eligibleDrivers.map((d) => {
                const selected = selectedDriverId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      setSelectedDriverId(selected ? "" : d.id)
                    }
                    className={`rounded-xl border p-4 text-left transition ${
                      selected
                        ? "border-[#0071E3] bg-[#0071E3]/6 ring-1 ring-[#0071E3] dark:border-[#409CFF] dark:bg-[#409CFF]/10"
                        : "border-[#E5E5EA] bg-white hover:border-[#0071E3]/40 dark:border-[#2A2D34] dark:bg-[#23262B]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {d.fullName}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]">
                        Available
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                      {d.mobile}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#0071E3] dark:text-[#409CFF]">
                      Language: {d.preferredLanguage}
                    </p>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Select Vehicle ({availableVehicles.length} available)</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {availableVehicles.map((v) => {
                const selected = selectedVehicleId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() =>
                      setSelectedVehicleId(selected ? "" : v.id)
                    }
                    className={`rounded-xl border p-4 text-left transition ${
                      selected
                        ? "border-[#0071E3] bg-[#0071E3]/6 ring-1 ring-[#0071E3] dark:border-[#409CFF] dark:bg-[#409CFF]/10"
                        : "border-[#E5E5EA] bg-white hover:border-[#0071E3]/40 dark:border-[#2A2D34] dark:bg-[#23262B]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {v.registrationNumber}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]">
                        Available
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                      {v.vehicleType}
                    </p>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Step 4 — Review & Confirm */}
      {step === 4 && (
        <Card>
          <CardHeader>
            <CardTitle>Step 4 — Review & Confirm</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">Customer</span>
              <p className="mt-1 font-semibold">{customerName}</p>
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">{customerMobile}</p>
            </div>
            <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">Parcel</span>
              <p className="mt-1 font-semibold">
                {parcelDescription} ({quantity} units, {weightKg} kg)
              </p>
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">Order {orderId}</p>
            </div>
            <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Pickup Warehouse
              </span>
              <p className="mt-1 font-semibold">{selectedWh.name}</p>
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">{selectedWh.city}</p>
            </div>
            <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Destination & Expected Delivery
              </span>
              <p className="mt-1 font-semibold">{deliveryAddress}</p>
              <p className="text-sm text-[#0071E3] dark:text-[#409CFF]">
                {formatDateTime(expectedIso)}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Assigned Driver
              </span>
              <p className="mt-1 font-semibold">
                {selectedDriver
                  ? `${selectedDriver.fullName} (${selectedDriver.preferredLanguage})`
                  : "Assign later"}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
              <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Assigned Vehicle
              </span>
              <p className="mt-1 font-semibold">
                {selectedVehicle
                  ? `${selectedVehicle.registrationNumber} (${selectedVehicle.vehicleType})`
                  : "Assign later"}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Footer Navigation */}
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          size="lg"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>

        {step < 4 ? (
          <Button
            variant="primary"
            size="lg"
            disabled={
              (step === 1 && !canAdvanceStep1) || (step === 2 && !canAdvanceStep2)
            }
            onClick={() => setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)}
          >
            Continue <ArrowRight className="h-4 w-4" />
          </Button>
        ) : (
          <Button variant="primary" size="lg" onClick={handleConfirmCreate}>
            <CheckCircle2 className="h-4.5 w-4.5" />
            {selectedDriver && selectedVehicle
              ? "Create Shipment & Verify Driver"
              : "Create Shipment"}
          </Button>
        )}
      </div>
    </div>
  );
}
