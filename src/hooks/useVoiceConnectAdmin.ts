"use client";

import * as React from "react";
import {
  adminVoiceFetch,
  ensureAdminVoiceToken,
  getVoiceWsUrl,
} from "@/lib/voiceConnectClient";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { Driver, DriverLanguage, Shipment, Vehicle, Warehouse } from "@/types/logistics";

export type DeviceConnectionState =
  | "CONNECTED"
  | "RECONNECTING"
  | "OFFLINE"
  | "NOT_PAIRED"
  | "REVOKED";

export interface DriverLiveGpsSnapshot {
  lat: number;
  lng: number;
  accuracy_meters: number;
  speed_kmh: number | null;
  shipment_id: string | null;
  shipment_tracking_id: string | null;
  updated_at: string;
}

export interface DriverDeviceStatusRow {
  driver_id: string;
  full_name: string;
  masked_mobile: string;
  preferred_language: string;
  device_id: string | null;
  device_label: string | null;
  connection_status: DeviceConnectionState;
  ws_connected: boolean;
  sound_enabled: boolean;
  notifications_enabled: boolean;
  gps_permission: string;
  speech_voices_count: number;
  last_heartbeat_at: string | null;
  last_gps?: DriverLiveGpsSnapshot | null;
}

export interface LiveVoiceCallRecord {
  call_id: string;
  organization_id: string;
  shipment_id: string;
  assignment_id: string | null;
  driver_id: string;
  device_id: string;
  shipment_tracking_id: string;
  driver_name: string;
  driver_mobile_masked: string;
  vehicle_reg: string;
  pickup_city: string;
  pickup_warehouse: string;
  delivery_city: string;
  language: string;
  is_test_call: boolean;
  status: string;
  pickup_attempts: number;
  pickup_max_attempts: number;
  attempts_remaining: number;
  pickup_code_expires_at: string | null;
  pickup_verified_at: string | null;
  pickup_confirmed: boolean;
  initiated_at: string;
  ringing_at: string | null;
  answered_at: string | null;
  ended_at: string | null;
  expires_at: string;
  duration_seconds: number;
  failure_reason: string | null;
  warehouse_demo_pickup_code: string | null;
}

export interface NetworkInfoSnapshot {
  lanIp: string | null;
  mobileBaseUrl: string;
  httpLanUrl: string | null;
  httpsLanUrl: string | null;
  httpsProxyActive: boolean;
  recommendedScheme: "https-tunnel" | "https-lan" | "http-lan";
  backendHealthy: boolean;
  backendPort: number;
  httpsPort: number;
}

export interface PairingCreatedResponse {
  pairing_id: string;
  driver_id: string;
  driver_name: string;
  pairing_token: string;
  pairing_code: string;
  pairing_url: string;
  qr_svg: string;
  expires_at: string;
}

function applyLivePhoneLocationToStore(params: {
  driverId: string;
  shipmentId?: string | null;
  shipmentTrackingId?: string | null;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  speedKmh?: number | null;
  timestampIso: string;
}): void {
  const {
    driverId,
    shipmentId,
    shipmentTrackingId,
    lat,
    lng,
    accuracyMeters = 15,
    speedKmh = null,
    timestampIso,
  } = params;

  useLogisticsStore.setState((s) => ({
    drivers: s.drivers.map((d) =>
      d.id === driverId
        ? {
            ...d,
            lastKnownLocation: {
              lat,
              lng,
              city: "Live Mobile GPS",
            },
            lastLocationUpdate: timestampIso,
          }
        : d
    ),
    shipments: s.shipments.map((sh) => {
      const matchesShipment =
        (shipmentId && sh.id === shipmentId) ||
        (shipmentTrackingId && sh.trackingId === shipmentTrackingId) ||
        sh.assignedDriverId === driverId;
      if (!matchesShipment) return sh;
      if (sh.status === "DELIVERED" || sh.status === "CANCELLED") return sh;
      return {
        ...sh,
        status: sh.status === "PICKUP_CONFIRMED" ? "IN_TRANSIT" : sh.status,
        currentLocation: {
          lat,
          lng,
          speedKmh: speedKmh ?? 0,
          headingDeg: sh.currentLocation?.headingDeg ?? 90,
          accuracyMeters,
          updatedAt: timestampIso,
          source: "BROWSER_GEOLOCATION",
        },
        updatedAt: timestampIso,
      };
    }),
  }));
}

function useVoiceConnectAdminEngine(enabled = true) {
  const [driverStatuses, setDriverStatuses] = React.useState<
    Record<string, DriverDeviceStatusRow>
  >({});
  const [calls, setCalls] = React.useState<LiveVoiceCallRecord[]>([]);
  const [networkInfo, setNetworkInfo] = React.useState<NetworkInfoSnapshot | null>(
    null
  );
  const [wsConnected, setWsConnected] = React.useState(false);
  const [backendError, setBackendError] = React.useState<string>("");

  const addToast = useLogisticsStore((s) => s.addToast);

  const refreshAll = React.useCallback(async () => {
    try {
      const [netRes, statusRes] = await Promise.all([
        fetch("/api/network-info", { cache: "no-store" }).then((r) =>
          r.json()
        ) as Promise<NetworkInfoSnapshot>,
        adminVoiceFetch<{
          drivers: DriverDeviceStatusRow[];
          calls: LiveVoiceCallRecord[];
        }>("/api/voice-connect/drivers/status"),
      ]);
      setNetworkInfo(netRes);
      const map: Record<string, DriverDeviceStatusRow> = {};
      for (const row of statusRes.drivers) {
        map[row.driver_id] = row;
        if (row.last_gps) {
          applyLivePhoneLocationToStore({
            driverId: row.driver_id,
            shipmentId: row.last_gps.shipment_id,
            shipmentTrackingId: row.last_gps.shipment_tracking_id,
            lat: row.last_gps.lat,
            lng: row.last_gps.lng,
            accuracyMeters: row.last_gps.accuracy_meters,
            speedKmh: row.last_gps.speed_kmh,
            timestampIso: row.last_gps.updated_at,
          });
        }
      }
      setDriverStatuses(map);
      setCalls(statusRes.calls);
      setBackendError("");
    } catch (err) {
      setBackendError(
        err instanceof Error ? err.message : "Voice Connect backend unavailable"
      );
    }
  }, []);

  React.useEffect(() => {
    if (!enabled) return;
    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const initTimer = window.setTimeout(() => {
      void refreshAll();
    }, 0);

    const startWs = async () => {
      try {
        const token = await ensureAdminVoiceToken();
        if (closed) return;
        const url = getVoiceWsUrl(
          `/ws/voice-connect/admin?token=${encodeURIComponent(token)}`
        );
        ws = new WebSocket(url);

        ws.onopen = () => {
          setWsConnected(true);
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data) as {
              type: string;
              driver_id?: string;
              connection_status?: DeviceConnectionState;
              sound_enabled?: boolean;
              notifications_enabled?: boolean;
              gps_permission?: string;
              speech_voices_count?: number;
              preferred_language?: string;
              call?: LiveVoiceCallRecord;
              tracking_token?: string;
              lat?: number;
              lng?: number;
              accuracy_meters?: number;
              speed_kmh?: number | null;
              shipment_id?: string | null;
              shipment_tracking_id?: string | null;
              timestamp?: string;
            };

            if (msg.type === "driver:status" && msg.driver_id) {
              setDriverStatuses((prev) => ({
                ...prev,
                [msg.driver_id!]: {
                  ...(prev[msg.driver_id!] || {
                    driver_id: msg.driver_id!,
                    full_name: "Driver",
                    masked_mobile: "",
                    preferred_language: "English",
                    device_id: null,
                    device_label: null,
                    ws_connected: false,
                    sound_enabled: false,
                    notifications_enabled: false,
                    gps_permission: "UNKNOWN",
                    speech_voices_count: 0,
                    last_heartbeat_at: null,
                  }),
                  connection_status: msg.connection_status ?? "CONNECTED",
                  last_heartbeat_at: new Date().toISOString(),
                },
              }));
            } else if (msg.type === "driver:capabilities" && msg.driver_id) {
              setDriverStatuses((prev) => ({
                ...prev,
                [msg.driver_id!]: {
                  ...(prev[msg.driver_id!] || {
                    driver_id: msg.driver_id!,
                    full_name: "Driver",
                    masked_mobile: "",
                    preferred_language: "English",
                    device_id: null,
                    device_label: null,
                    ws_connected: true,
                    sound_enabled: false,
                    notifications_enabled: false,
                    gps_permission: "UNKNOWN",
                    speech_voices_count: 0,
                    last_heartbeat_at: null,
                  }),
                  connection_status: msg.connection_status ?? "CONNECTED",
                  sound_enabled: msg.sound_enabled ?? prev[msg.driver_id!]?.sound_enabled ?? false,
                  notifications_enabled:
                    msg.notifications_enabled ??
                    prev[msg.driver_id!]?.notifications_enabled ??
                    false,
                  gps_permission:
                    msg.gps_permission ??
                    prev[msg.driver_id!]?.gps_permission ??
                    "UNKNOWN",
                  speech_voices_count:
                    msg.speech_voices_count ??
                    prev[msg.driver_id!]?.speech_voices_count ??
                    0,
                  preferred_language:
                    msg.preferred_language ??
                    prev[msg.driver_id!]?.preferred_language ??
                    "English",
                },
              }));
            } else if (msg.type === "call:update" && msg.call) {
              const incoming = msg.call;
              setCalls((prev) => {
                const rest = prev.filter((c) => c.call_id !== incoming.call_id);
                return [incoming, ...rest].slice(0, 30);
              });
              if (incoming.status === "VERIFIED" && !incoming.pickup_confirmed) {
                addToast({
                  title: `Pickup Code Verified (${incoming.shipment_tracking_id})`,
                  description: `${incoming.driver_name} verified the 6-digit pickup code from mobile keypad.`,
                  variant: "success",
                });
              } else if (incoming.pickup_confirmed) {
                useLogisticsStore.setState((s) => ({
                  shipments: s.shipments.map((sh) =>
                    sh.id === incoming.shipment_id ||
                    sh.trackingId === incoming.shipment_tracking_id
                      ? { ...sh, status: "PICKUP_CONFIRMED" }
                      : sh
                  ),
                }));
              }
            } else if (
              msg.type === "tracking:location" &&
              msg.driver_id &&
              msg.lat !== undefined &&
              msg.lng !== undefined
            ) {
              applyLivePhoneLocationToStore({
                driverId: msg.driver_id,
                shipmentId: msg.shipment_id,
                shipmentTrackingId: msg.shipment_tracking_id,
                lat: msg.lat,
                lng: msg.lng,
                accuracyMeters: msg.accuracy_meters,
                speedKmh: msg.speed_kmh,
                timestampIso: msg.timestamp || new Date().toISOString(),
              });
            }
          } catch {
            // ignore malformed WS message
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (!closed) {
            reconnectTimer = window.setTimeout(() => void startWs(), 3000);
          }
        };
      } catch {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(() => void startWs(), 4500);
        }
      }
    };

    void startWs();
    const poll = window.setInterval(() => void refreshAll(), 15000);
    return () => {
      closed = true;
      window.clearTimeout(initTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      window.clearInterval(poll);
      ws?.close();
    };
  }, [addToast, enabled, refreshAll]);

  const createPairing = React.useCallback(
    async (
      driver: Driver,
      vehicle?: Vehicle | null,
      overrideBaseUrl?: string
    ): Promise<PairingCreatedResponse> => {
      let base = overrideBaseUrl?.trim() || networkInfo?.mobileBaseUrl || "";
      if (!base) {
        const net = (await fetch("/api/network-info", { cache: "no-store" }).then((r) =>
          r.json()
        )) as NetworkInfoSnapshot;
        setNetworkInfo(net);
        base = net.mobileBaseUrl || `${window.location.protocol}//${window.location.host}`;
      }
      const res = await adminVoiceFetch<PairingCreatedResponse>(
        "/api/voice-connect/pairing/create",
        {
          method: "POST",
          body: JSON.stringify({
            driver_id: driver.id,
            mobile_base_url: base,
            driver_snapshot: {
              id: driver.id,
              full_name: driver.fullName,
              mobile: driver.mobile,
              preferred_language: driver.preferredLanguage,
              licence_number: driver.licenceNumber,
              licence_expiry: driver.licenceExpiry,
              vehicle_reg: vehicle?.registrationNumber ?? "TN 01 AB 1234",
            },
          }),
        }
      );
      await refreshAll();
      return res;
    },
    [networkInfo, refreshAll]
  );

  const disconnectDevice = React.useCallback(
    async (driverId: string) => {
      await adminVoiceFetch(`/api/voice-connect/devices/${encodeURIComponent(driverId)}/disconnect`, {
        method: "POST",
      });
      await refreshAll();
    },
    [refreshAll]
  );

  const initiateCall = React.useCallback(
    async (params: {
      driver: Driver;
      shipment?: Shipment | null;
      vehicle?: Vehicle | null;
      warehouse?: Warehouse | null;
      language?: DriverLanguage;
      isTestCall?: boolean;
    }): Promise<LiveVoiceCallRecord> => {
      const { driver, shipment, vehicle, warehouse, language, isTestCall } = params;
      const res = await adminVoiceFetch<{ call: LiveVoiceCallRecord }>(
        "/api/voice-connect/calls/initiate",
        {
          method: "POST",
          body: JSON.stringify({
            driver_id: driver.id,
            shipment_id: shipment?.id ?? null,
            language: language ?? driver.preferredLanguage,
            is_test_call: Boolean(isTestCall),
            replace_existing: true,
            driver_snapshot: {
              id: driver.id,
              full_name: driver.fullName,
              mobile: driver.mobile,
              preferred_language: driver.preferredLanguage,
              licence_number: driver.licenceNumber,
              licence_expiry: driver.licenceExpiry,
              warehouse_id: warehouse?.id,
              vehicle_reg: vehicle?.registrationNumber ?? "TN 01 AB 1234",
            },
            shipment_snapshot: shipment
              ? {
                  id: shipment.id,
                  tracking_id: shipment.trackingId,
                  order_id: shipment.orderId,
                  warehouse_id: shipment.warehouseId,
                  warehouse_name: warehouse?.name ?? `${shipment.pickupLocation.city} Warehouse`,
                  customer_name: shipment.customer.name,
                  customer_mobile_masked: shipment.customer.mobile,
                  pickup_city: shipment.pickupLocation.city,
                  pickup_address: shipment.pickupLocation.address,
                  pickup_lat: shipment.pickupLocation.lat,
                  pickup_lng: shipment.pickupLocation.lng,
                  delivery_city: shipment.deliveryLocation.city,
                  delivery_address: shipment.deliveryLocation.address,
                  delivery_lat: shipment.deliveryLocation.lat,
                  delivery_lng: shipment.deliveryLocation.lng,
                  status: shipment.status,
                  vehicle_id: vehicle?.id ?? shipment.assignedVehicleId,
                  vehicle_reg: vehicle?.registrationNumber ?? "TN 01 AB 1234",
                  vehicle_type: vehicle?.vehicleType ?? "Mini Truck",
                }
              : null,
          }),
        }
      );
      setCalls((prev) => [res.call, ...prev.filter((c) => c.call_id !== res.call.call_id)]);
      return res.call;
    },
    []
  );

  const cancelCall = React.useCallback(async (callId: string) => {
    const res = await adminVoiceFetch<{ call: LiveVoiceCallRecord }>(
      `/api/voice-connect/calls/${encodeURIComponent(callId)}/cancel`,
      { method: "POST" }
    );
    setCalls((prev) => [res.call, ...prev.filter((c) => c.call_id !== res.call.call_id)]);
    return res.call;
  }, []);

  const resendPickupCode = React.useCallback(async (callId: string) => {
    const res = await adminVoiceFetch<{ call: LiveVoiceCallRecord }>(
      `/api/voice-connect/calls/${encodeURIComponent(callId)}/resend-code`,
      { method: "POST" }
    );
    setCalls((prev) => [res.call, ...prev.filter((c) => c.call_id !== res.call.call_id)]);
    return res.call;
  }, []);

  return React.useMemo(
    () => ({
      driverStatuses,
      calls,
      networkInfo,
      wsConnected,
      backendError,
      refreshAll,
      createPairing,
      disconnectDevice,
      initiateCall,
      cancelCall,
      resendPickupCode,
    }),
    [
      driverStatuses,
      calls,
      networkInfo,
      wsConnected,
      backendError,
      refreshAll,
      createPairing,
      disconnectDevice,
      initiateCall,
      cancelCall,
      resendPickupCode,
    ]
  );
}

type VoiceConnectAdminContextValue = ReturnType<typeof useVoiceConnectAdminEngine>;

const VoiceConnectAdminContext =
  React.createContext<VoiceConnectAdminContextValue | null>(null);

export function VoiceConnectAdminProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const value = useVoiceConnectAdminEngine(true);
  return React.createElement(
    VoiceConnectAdminContext.Provider,
    { value },
    children
  );
}

export function useVoiceConnectAdmin(enabled = true) {
  const ctx = React.useContext(VoiceConnectAdminContext);
  const local = useVoiceConnectAdminEngine(!ctx && enabled);
  return ctx ?? local;
}
