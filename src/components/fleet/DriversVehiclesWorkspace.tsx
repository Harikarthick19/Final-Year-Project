"use client";

import * as React from "react";
import Link from "next/link";
import {
  Edit3,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Truck,
  Users,
} from "lucide-react";
import { ReplaceDriverModal } from "@/components/shipments/ReplaceDriverModal";
import {
  AdminCallMonitorDialog,
  DeviceStatusBadge,
  DriverPairingModal,
} from "@/components/verification/VoiceConnectAdminControls";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, SelectNative } from "@/components/ui/input";
import { SUPPORTED_LANGUAGES, VEHICLE_TYPES } from "@/config/constants";
import { useMounted } from "@/hooks/useMounted";
import { useVoiceConnectAdmin, type LiveVoiceCallRecord } from "@/hooks/useVoiceConnectAdmin";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { Driver, DriverLanguage, Vehicle, VehicleType } from "@/types/logistics";

export function DriversVehiclesWorkspace({
  initialTab = "DRIVERS",
}: {
  initialTab?: "DRIVERS" | "VEHICLES";
}) {
  const mounted = useMounted();
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const shipments = useLogisticsStore((s) => s.shipments);
  const addDriver = useLogisticsStore((s) => s.addDriver);
  const updateDriver = useLogisticsStore((s) => s.updateDriver);
  const addVehicle = useLogisticsStore((s) => s.addVehicle);
  const updateVehicle = useLogisticsStore((s) => s.updateVehicle);

  const [tab, setTab] = React.useState<"DRIVERS" | "VEHICLES">(initialTab);
  const [search, setSearch] = React.useState("");
  const [replaceShipmentId, setReplaceShipmentId] = React.useState<string | null>(
    null
  );
  const [pairingDriver, setPairingDriver] = React.useState<Driver | null>(null);
  const [activeCallId, setActiveCallId] = React.useState<string | null>(null);

  const voice = useVoiceConnectAdmin(mounted);
  const addToast = useLogisticsStore((s) => s.addToast);

  // Add / Edit Driver modal state
  const [driverModalOpen, setDriverModalOpen] = React.useState(false);
  const [editingDriver, setEditingDriver] = React.useState<Driver | null>(null);
  const [drvName, setDrvName] = React.useState("");
  const [drvMobile, setDrvMobile] = React.useState("+91 98401 55442");
  const [drvLang, setDrvLang] = React.useState<DriverLanguage>("Tamil");
  const [drvLicence, setDrvLicence] = React.useState("TN-09-2023009844");

  // Add / Edit Vehicle modal state
  const [vehicleModalOpen, setVehicleModalOpen] = React.useState(false);
  const [editingVehicle, setEditingVehicle] = React.useState<Vehicle | null>(null);
  const [vehReg, setVehReg] = React.useState("TN 01 BH 8821");
  const [vehType, setVehType] = React.useState<VehicleType>("Mini Truck");
  const [vehCap, setVehCap] = React.useState(1800);

  if (!mounted) return null;

  const q = search.trim().toLowerCase();
  const filteredDrivers = drivers.filter((d) =>
    q
      ? d.fullName.toLowerCase().includes(q) ||
        d.mobile.toLowerCase().includes(q) ||
        d.preferredLanguage.toLowerCase().includes(q)
      : true
  );
  const filteredVehicles = vehicles.filter((v) =>
    q
      ? v.registrationNumber.toLowerCase().includes(q) ||
        v.vehicleType.toLowerCase().includes(q)
      : true
  );

  const openAddDriver = () => {
    setEditingDriver(null);
    setDrvName("");
    setDrvMobile("+91 98401 55442");
    setDrvLang("Tamil");
    setDrvLicence("TN-09-2023009844");
    setDriverModalOpen(true);
  };

  const openEditDriver = (d: Driver) => {
    setEditingDriver(d);
    setDrvName(d.fullName);
    setDrvMobile(d.mobile);
    setDrvLang(d.preferredLanguage);
    setDrvLicence(d.licenceNumber);
    setDriverModalOpen(true);
  };

  const handleSaveDriver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!drvName.trim()) return;
    if (editingDriver) {
      updateDriver(editingDriver.id, {
        fullName: drvName.trim(),
        mobile: drvMobile.trim(),
        preferredLanguage: drvLang,
        licenceNumber: drvLicence.trim(),
      });
    } else {
      addDriver({
        fullName: drvName.trim(),
        mobile: drvMobile.trim(),
        preferredLanguage: drvLang,
        licenceNumber: drvLicence.trim(),
        licenceExpiry: "2029-12-31",
        active: true,
      });
    }
    setDriverModalOpen(false);
  };

  const openAddVehicle = () => {
    setEditingVehicle(null);
    setVehReg("TN 01 BH 8821");
    setVehType("Mini Truck");
    setVehCap(1800);
    setVehicleModalOpen(true);
  };

  const openEditVehicle = (v: Vehicle) => {
    setEditingVehicle(v);
    setVehReg(v.registrationNumber);
    setVehType(v.vehicleType);
    setVehCap(v.capacityKg);
    setVehicleModalOpen(true);
  };

  const handleSaveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehReg.trim()) return;
    if (editingVehicle) {
      updateVehicle(editingVehicle.id, {
        registrationNumber: vehReg.trim().toUpperCase(),
        vehicleType: vehType,
        capacityKg: vehCap,
      });
    } else {
      addVehicle({
        registrationNumber: vehReg.trim().toUpperCase(),
        vehicleType: vehType,
        capacityKg: vehCap,
        availability: "AVAILABLE",
        maintenanceStatus: "OPERATIONAL",
        insuranceExpiry: "2027-12-31",
        registrationDocStatus: "VALID",
      });
    }
    setVehicleModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
            Drivers & Vehicles
          </h1>
          <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
            Manage your delivery drivers, preferred languages, and fleet vehicles.
          </p>
        </div>

        <Button
          variant="primary"
          size="default"
          onClick={tab === "DRIVERS" ? openAddDriver : openAddVehicle}
        >
          <Plus className="h-4 w-4" />
          {tab === "DRIVERS" ? "Add Driver" : "Add Vehicle"}
        </Button>
      </div>

      {/* Primary Tabs: Drivers | Vehicles */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5EA] pb-3 dark:border-[#2A2D34]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("DRIVERS")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
              tab === "DRIVERS"
                ? "bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#101114]"
                : "bg-white text-[#6E6E73] hover:text-[#1D1D1F] dark:bg-[#1A1C20] dark:text-[#A1A1AA]"
            }`}
          >
            <Users className="h-4 w-4" />
            Drivers ({drivers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("VEHICLES")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
              tab === "VEHICLES"
                ? "bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#101114]"
                : "bg-white text-[#6E6E73] hover:text-[#1D1D1F] dark:bg-[#1A1C20] dark:text-[#A1A1AA]"
            }`}
          >
            <Truck className="h-4 w-4" />
            Vehicles ({vehicles.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#6E6E73]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === "DRIVERS"
                ? "Search drivers or language..."
                : "Search registration or type..."
            }
            className="pl-10"
          />
        </div>
      </div>

      {/* Drivers Tab */}
      {tab === "DRIVERS" && (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E5EA] bg-[#F5F5F7]/60 text-xs font-semibold uppercase tracking-wider text-[#6E6E73] dark:border-[#2A2D34] dark:bg-[#23262B]/60 dark:text-[#A1A1AA]">
                  <tr>
                    <th className="px-6 py-3.5">Driver</th>
                    <th className="px-6 py-3.5">Preferred Language</th>
                    <th className="px-6 py-3.5">Mobile Device</th>
                    <th className="px-6 py-3.5">Availability</th>
                    <th className="px-6 py-3.5">Current Shipment</th>
                    <th className="px-6 py-3.5">Verification</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA] dark:divide-[#2A2D34]">
                  {filteredDrivers.map((d) => {
                    const sh = shipments.find((s) => s.id === d.currentShipmentId);
                    const devRow = voice.driverStatuses[d.id];
                    return (
                      <tr
                        key={d.id}
                        className="hover:bg-[#F5F5F7]/50 dark:hover:bg-[#23262B]/40"
                      >
                        <td className="px-6 py-4">
                          <Link
                            href={`/admin/drivers/${d.id}`}
                            className="font-semibold text-[#1D1D1F] hover:text-[#0071E3] dark:text-[#F5F5F7] dark:hover:text-[#409CFF]"
                          >
                            {d.fullName}
                          </Link>
                          <div className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                            {d.mobile}
                          </div>
                        </td>
                        <td className="px-6 py-4 font-medium">
                          {d.preferredLanguage}
                        </td>
                        <td className="px-6 py-4">
                          <DeviceStatusBadge status={devRow?.connection_status} />
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                              d.availability === "AVAILABLE"
                                ? "bg-emerald-50 text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]"
                                : d.availability === "ON_DUTY"
                                ? "bg-blue-50 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]"
                                : d.availability === "VERIFICATION_PENDING"
                                ? "bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]"
                                : "bg-[#F5F5F7] text-[#6E6E73] dark:bg-[#23262B]"
                            }`}
                          >
                            {d.availability === "AVAILABLE"
                              ? "Available"
                              : d.availability === "ON_DUTY"
                              ? "On Delivery"
                              : d.availability === "VERIFICATION_PENDING"
                              ? "Verifying"
                              : "Inactive"}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {sh ? (
                            <Link
                              href={`/admin/shipments/${sh.id}`}
                              className="font-semibold text-[#0071E3] hover:underline dark:text-[#409CFF]"
                            >
                              {sh.trackingId}
                            </Link>
                          ) : (
                            <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                              None
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm capitalize text-[#6E6E73] dark:text-[#A1A1AA]">
                          {d.verificationStatus.replace(/_/g, " ").toLowerCase()}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setPairingDriver(d)}
                            >
                              <Smartphone className="h-3.5 w-3.5 text-[#0071E3]" />{" "}
                              {devRow?.connection_status === "CONNECTED"
                                ? "Device"
                                : "Connect Device"}
                            </Button>
                            {devRow?.connection_status === "CONNECTED" && (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={async () => {
                                  try {
                                    const veh = vehicles.find((v) => v.id === d.assignedVehicleId);
                                    const call = await voice.initiateCall({
                                      driver: d,
                                      shipment: sh ?? null,
                                      vehicle: veh ?? null,
                                      isTestCall: !sh,
                                    });
                                    setActiveCallId(call.call_id);
                                  } catch (err) {
                                    addToast({
                                      title: "Could not start call",
                                      description: err instanceof Error ? err.message : "Device offline",
                                      variant: "error",
                                    });
                                  }
                                }}
                              >
                                <PhoneCall className="h-3.5 w-3.5" />{" "}
                                {sh ? "Initiate Driver Call" : "Test Call"}
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditDriver(d)}
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </Button>
                            {sh ? (
                              <>
                                <Link href={`/admin/shipments/${sh.id}`}>
                                  <Button variant="outline" size="sm">
                                    View Assignment
                                  </Button>
                                </Link>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setReplaceShipmentId(sh.id)}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" /> Replace
                                </Button>
                              </>
                            ) : (
                              <Link href={`/admin/drivers/${d.id}`}>
                                <Button variant="ghost" size="sm">
                                  Details
                                </Button>
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Vehicles Tab */}
      {tab === "VEHICLES" && (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5E5EA] bg-[#F5F5F7]/60 text-xs font-semibold uppercase tracking-wider text-[#6E6E73] dark:border-[#2A2D34] dark:bg-[#23262B]/60 dark:text-[#A1A1AA]">
                  <tr>
                    <th className="px-6 py-3.5">Registration Number</th>
                    <th className="px-6 py-3.5">Vehicle Type</th>
                    <th className="px-6 py-3.5">Assigned Driver</th>
                    <th className="px-6 py-3.5">Active Shipment</th>
                    <th className="px-6 py-3.5">Availability</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA] dark:divide-[#2A2D34]">
                  {filteredVehicles.map((v) => {
                    const drv = drivers.find((d) => d.id === v.assignedDriverId);
                    const sh = shipments.find((s) => s.id === v.currentShipmentId);
                    return (
                      <tr
                        key={v.id}
                        className="hover:bg-[#F5F5F7]/50 dark:hover:bg-[#23262B]/40"
                      >
                        <td className="px-6 py-4 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {v.registrationNumber}
                        </td>
                        <td className="px-6 py-4 text-[#6E6E73] dark:text-[#A1A1AA]">
                          {v.vehicleType}
                        </td>
                        <td className="px-6 py-4">
                          {drv ? drv.fullName : "Unassigned"}
                        </td>
                        <td className="px-6 py-4">
                          {sh ? (
                            <Link
                              href={`/admin/shipments/${sh.id}`}
                              className="font-semibold text-[#0071E3] hover:underline dark:text-[#409CFF]"
                            >
                              {sh.trackingId}
                            </Link>
                          ) : (
                            <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                              None
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                              v.availability === "AVAILABLE"
                                ? "bg-emerald-50 text-[#16865C] dark:bg-[#34D399]/15 dark:text-[#34D399]"
                                : v.availability === "IN_USE"
                                ? "bg-blue-50 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]"
                                : "bg-amber-50 text-[#D97706] dark:bg-amber-500/15 dark:text-[#FBBF24]"
                            }`}
                          >
                            {v.availability === "AVAILABLE"
                              ? "Available"
                              : v.availability === "IN_USE"
                              ? "In Use"
                              : "Maintenance"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditVehicle(v)}
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </Button>
                            {sh && (
                              <Link href={`/admin/shipments/${sh.id}`}>
                                <Button variant="outline" size="sm">
                                  View Shipment
                                </Button>
                              </Link>
                            )}
                            <Link href={`/admin/vehicles/${v.id}`}>
                              <Button variant="ghost" size="sm">
                                History
                              </Button>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Driver Add/Edit Modal */}
      <Dialog open={driverModalOpen} onOpenChange={setDriverModalOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingDriver ? "Edit Driver" : "Add Driver"}
            </DialogTitle>
            <DialogDescription>
              Driver receives verification calls in their preferred language.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveDriver} className="space-y-4 text-sm">
            <div>
              <label className="mb-1.5 block font-medium">Full Name *</label>
              <Input
                value={drvName}
                onChange={(e) => setDrvName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block font-medium">Mobile Number *</label>
              <Input
                value={drvMobile}
                onChange={(e) => setDrvMobile(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block font-medium">
                Preferred Language
              </label>
              <SelectNative
                value={drvLang}
                onChange={(e) => setDrvLang(e.target.value as DriverLanguage)}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </SelectNative>
            </div>
            <div>
              <label className="mb-1.5 block font-medium">Licence Number</label>
              <Input
                value={drvLicence}
                onChange={(e) => setDrvLicence(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDriverModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Driver
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Vehicle Add/Edit Modal */}
      <Dialog open={vehicleModalOpen} onOpenChange={setVehicleModalOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingVehicle ? "Edit Vehicle" : "Add Vehicle"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveVehicle} className="space-y-4 text-sm">
            <div>
              <label className="mb-1.5 block font-medium">
                Registration Number *
              </label>
              <Input
                value={vehReg}
                onChange={(e) => setVehReg(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block font-medium">Vehicle Type</label>
              <SelectNative
                value={vehType}
                onChange={(e) => setVehType(e.target.value as VehicleType)}
              >
                {VEHICLE_TYPES.map((vt) => (
                  <option key={vt} value={vt}>
                    {vt}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div>
              <label className="mb-1.5 block font-medium">Capacity (kg)</label>
              <Input
                type="number"
                value={vehCap}
                onChange={(e) => setVehCap(Number(e.target.value))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setVehicleModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Vehicle
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3-Step Replace Driver Modal */}
      {replaceShipmentId && (
        <ReplaceDriverModal
          open={Boolean(replaceShipmentId)}
          onOpenChange={(open) => !open && setReplaceShipmentId(null)}
          shipmentId={replaceShipmentId}
        />
      )}

      {/* Voice Connect Mobile Device Pairing Modal */}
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

      {/* Live Voice Call Status & Pickup Verification Monitor */}
      <AdminCallMonitorDialog
        call={voice.calls.find((c) => c.call_id === activeCallId) ?? null}
        onClose={() => setActiveCallId(null)}
        onCancelCall={voice.cancelCall}
        onCallAgain={async (prevCall: LiveVoiceCallRecord) => {
          const drv = drivers.find((d) => d.id === prevCall.driver_id);
          if (!drv) return;
          const sh = shipments.find((s) => s.id === prevCall.shipment_id);
          const veh = vehicles.find((v) => v.id === drv.assignedVehicleId);
          const next = await voice.initiateCall({
            driver: drv,
            shipment: sh ?? null,
            vehicle: veh ?? null,
            isTestCall: prevCall.is_test_call,
          });
          setActiveCallId(next.call_id);
        }}
        onResendCode={voice.resendPickupCode}
      />
    </div>
  );
}
