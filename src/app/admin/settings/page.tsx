"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Pause,
  Play,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SelectNative } from "@/components/ui/input";
import { SimulationBadge } from "@/components/ui/status-badge";
import { BRAND_CONFIG } from "@/config/brand";
import { useMounted } from "@/hooks/useMounted";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { MapProvider } from "@/types/logistics";

export default function SettingsPage() {
  const mounted = useMounted();
  const shipments = useLogisticsStore((s) => s.shipments);
  const challenges = useLogisticsStore((s) => s.challenges);

  const mapProvider = useLogisticsStore((s) => s.mapProvider);
  const setMapProvider = useLogisticsStore((s) => s.setMapProvider);
  const integrationMode = useLogisticsStore((s) => s.integrationMode);
  const setIntegrationMode = useLogisticsStore((s) => s.setIntegrationMode);
  const simulationRunning = useLogisticsStore((s) => s.simulationRunning);
  const simulationSpeed = useLogisticsStore((s) => s.simulationSpeed);
  const setSimulationRunning = useLogisticsStore((s) => s.setSimulationRunning);
  const setSimulationSpeed = useLogisticsStore((s) => s.setSimulationSpeed);
  const resetDemoData = useLogisticsStore((s) => s.resetDemoData);
  const simulateShipmentDelay = useLogisticsStore(
    (s) => s.simulateShipmentDelay
  );
  const retryVoiceCall = useLogisticsStore((s) => s.retryVoiceCall);
  const dispatchCustomerNotification = useLogisticsStore(
    (s) => s.dispatchCustomerNotification
  );
  const addToast = useLogisticsStore((s) => s.addToast);

  const activeShipments = shipments.filter(
    (s) => s.status === "IN_TRANSIT" || s.status === "OUT_FOR_DELIVERY"
  );
  const [demoShipmentId, setDemoShipmentId] = React.useState("");
  const effectiveShipmentId =
    demoShipmentId || activeShipments[0]?.id || shipments[0]?.id || "";

  if (!mounted) return null;

  const targetShipment = shipments.find((s) => s.id === effectiveShipmentId);
  const pendingChallenge = challenges.find((c) => c.status === "PENDING");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-[28px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[32px]">
          Settings
        </h1>
        <p className="mt-1 text-base text-[#6E6E73] dark:text-[#A1A1AA]">
          Configure map preferences, backend connections, and the demonstration environment.
        </p>
      </div>

      {/* General & Map Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Workspace & Map Provider</CardTitle>
          <CardDescription>
            {BRAND_CONFIG.productName} • {BRAND_CONFIG.companyName}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block font-medium">Connection Mode</label>
            <SelectNative
              value={integrationMode}
              onChange={(e) =>
                setIntegrationMode(e.target.value as "simulation" | "api")
              }
            >
              <option value="simulation">Demo Environment (Simulated data)</option>
              <option value="api">Live Company Server (FastAPI)</option>
            </SelectNative>
          </div>
          <div>
            <label className="mb-1.5 block font-medium">Default Map</label>
            <SelectNative
              value={mapProvider}
              onChange={(e) => setMapProvider(e.target.value as MapProvider)}
            >
              <option value="osm">OpenStreetMap</option>
              <option value="google">Google Maps</option>
              <option value="apple">Apple Maps</option>
            </SelectNative>
          </div>
        </CardContent>
      </Card>

      {/* Demo Environment — All Simulation Controls Isolated Here */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Demo Environment</CardTitle>
            <SimulationBadge label="Simulated Controls" />
          </div>
          <CardDescription>
            Test live truck movement, delays, voice calls, and SMS delivery without affecting real carriers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F5F7] p-4 dark:bg-[#23262B]">
            <div>
              <p className="font-semibold">Simulate Driver Movement</p>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Moves active trucks smoothly along their delivery routes.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={simulationRunning ? "primary" : "outline"}
                size="sm"
                onClick={() => setSimulationRunning(!simulationRunning)}
              >
                {simulationRunning ? (
                  <>
                    <Pause className="h-3.5 w-3.5" /> Pause Movement
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" /> Start Movement
                  </>
                )}
              </Button>
              {([1, 2, 5] as const).map((spd) => (
                <Button
                  key={spd}
                  variant={simulationSpeed === spd ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSimulationSpeed(spd)}
                >
                  {spd}x
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-[#E5E5EA] p-4 dark:border-[#2A2D34]">
            <label className="block font-medium">
              Test Actions on Sample Shipment
            </label>
            <SelectNative
              value={effectiveShipmentId}
              onChange={(e) => setDemoShipmentId(e.target.value)}
            >
              {shipments.slice(0, 20).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.trackingId} — {s.pickupLocation.city} → {s.deliveryLocation.city} ({s.status})
                </option>
              ))}
            </SelectNative>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button
                variant="outline"
                size="sm"
                disabled={!targetShipment}
                onClick={() =>
                  targetShipment &&
                  simulateShipmentDelay(
                    targetShipment.id,
                    "Simulated highway congestion delay",
                    45
                  )
                }
              >
                <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
                Simulate Delay
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!pendingChallenge}
                onClick={() =>
                  pendingChallenge && retryVoiceCall(pendingChallenge.id)
                }
              >
                <PhoneCall className="h-3.5 w-3.5 text-[#0071E3]" />
                Simulate Voice Call
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!targetShipment}
                onClick={() => {
                  if (!targetShipment) return;
                  dispatchCustomerNotification({
                    shipment: targetShipment,
                    type: "REVISED_ETA",
                    eventKey: `${targetShipment.id}:DEMO_SMS_${Date.now()}`,
                    message: `Demo SMS: Shipment ${targetShipment.trackingId} update sent to customer.`,
                  });
                  addToast({
                    title: "Simulated SMS Sent",
                    description: `Demo SMS logged for ${targetShipment.trackingId}.`,
                    variant: "success",
                  });
                }}
              >
                <Send className="h-3.5 w-3.5 text-[#16865C]" />
                Simulate SMS Delivery
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#E5E5EA] pt-4 dark:border-[#2A2D34]">
            <span className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              Restore all 3 warehouses, 20 drivers, 15 vehicles, and 50 shipments.
            </span>
            <Button variant="destructive" size="sm" onClick={resetDemoData}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Audit Log Access */}
      <Card>
        <CardContent className="flex items-center justify-between p-6 text-sm">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-[#16865C] dark:text-[#34D399]" />
            <div>
              <p className="font-semibold">Security & Activity Logs</p>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                View operator sign-ins, shipment edits, and driver handovers.
              </p>
            </div>
          </div>
          <Link href="/admin/audit-logs">
            <Button variant="outline" size="sm">
              Open Activity Log
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
