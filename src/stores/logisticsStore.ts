"use client";

import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { getDefaultMapProvider } from "@/adapters/mapProviderAdapter";
import type {
  AssignDriverRequest,
  CreateShipmentRequest,
  ReassignDriverRequest,
} from "@/adapters/apiContract";
import {
  ALLOWED_STATUS_TRANSITIONS,
  OTP_POLICY,
} from "@/config/constants";
import {
  computeBearingDeg,
  generateOtpCode,
  generateSecureToken,
  generateTrackingId,
  hashOtpForDemo,
  interpolatePoint,
  maskMobile,
} from "@/lib/utils";
import { createSeedDataset } from "@/mocks/seedData";
import { evaluateShipmentDelayRules } from "@/services/delayDetectionService";
import { calculateShipmentEta } from "@/services/etaService";
import {
  buildDriverSmsMessage,
  buildVoiceVerificationScript,
} from "@/services/voiceTemplates";
import type {
  AuditLog,
  AuthSession,
  DelayEvent,
  Driver,
  DriverAssignment,
  DriverLanguage,
  LocationUpdate,
  MapProvider,
  Notification,
  NotificationType,
  Organization,
  Shipment,
  ShipmentEvent,
  ShipmentStatus,
  UserRole,
  Vehicle,
  VerificationChallenge,
  VoiceCall,
  Warehouse,
} from "@/types/logistics";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: "default" | "success" | "warning" | "error";
}

export interface LogisticsState {
  // Core domain entities
  organization: Organization;
  warehouses: Warehouse[];
  drivers: Driver[];
  vehicles: Vehicle[];
  shipments: Shipment[];
  assignments: DriverAssignment[];
  challenges: VerificationChallenge[];
  voiceCalls: VoiceCall[];
  locationUpdates: LocationUpdate[];
  events: ShipmentEvent[];
  notifications: Notification[];
  delayEvents: DelayEvent[];
  auditLogs: AuditLog[];

  // Operational UI & simulation controls
  session: AuthSession | null;
  integrationMode: "simulation" | "api";
  mapProvider: MapProvider;
  simulationRunning: boolean;
  simulationSpeed: 1 | 2 | 5;
  lastTickAt: string | null;
  toasts: ToastItem[];
  commandPaletteOpen: boolean;

  // Actions — UI & Config
  setCommandPaletteOpen: (open: boolean) => void;
  setMapProvider: (provider: MapProvider) => void;
  setIntegrationMode: (mode: "simulation" | "api") => void;
  setSimulationRunning: (running: boolean) => void;
  setSimulationSpeed: (speed: 1 | 2 | 5) => void;
  addToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
  resetDemoData: () => void;

  // Actions — Authentication (Demo RBAC + MFA)
  login: (params: { email: string; name: string; role: UserRole }) => void;
  verifyAuthMfa: (code: string) => boolean;
  logout: () => void;

  // Actions — Shipments
  createShipment: (payload: CreateShipmentRequest) => {
    shipment: Shipment;
    trackingToken?: string;
    challengeId?: string;
  };
  updateShipment: (
    shipmentId: string,
    patch: Partial<
      Pick<
        Shipment,
        | "priority"
        | "specialInstructions"
        | "expectedDeliveryAt"
        | "parcelQuantity"
        | "parcelWeightKg"
      >
    >
  ) => void;
  cancelShipment: (shipmentId: string, reason: string) => void;
  markShipmentDelivered: (shipmentId: string) => void;
  markShipmentDeliveryFailed: (shipmentId: string, reason: string) => void;

  // Actions — Drivers & Vehicles
  addDriver: (
    input: Omit<
      Driver,
      | "id"
      | "organizationId"
      | "assignedVehicleId"
      | "currentShipmentId"
      | "availability"
      | "verificationStatus"
      | "lastKnownLocation"
      | "lastLocationUpdate"
      | "completedShipments"
      | "onTimeRate"
    >
  ) => Driver;
  updateDriver: (driverId: string, patch: Partial<Driver>) => void;
  toggleDriverActive: (driverId: string) => void;
  addVehicle: (
    input: Omit<
      Vehicle,
      | "id"
      | "organizationId"
      | "assignedDriverId"
      | "currentShipmentId"
      | "lastKnownLocation"
    >
  ) => Vehicle;
  updateVehicle: (vehicleId: string, patch: Partial<Vehicle>) => void;

  // Actions — Assignment & Voice/OTP Verification
  assignDriverAndVehicle: (
    shipmentId: string,
    payload: AssignDriverRequest
  ) => { ok: boolean; error?: string; trackingToken?: string; challengeId?: string };
  reassignDriver: (
    shipmentId: string,
    payload: ReassignDriverRequest
  ) => { ok: boolean; error?: string; trackingToken?: string; challengeId?: string };
  initiateVerification: (
    shipmentId: string,
    assignmentId: string,
    language?: DriverLanguage
  ) => { challengeId: string; trackingToken: string } | null;
  retryVoiceCall: (challengeId: string) => void;
  resendSmsVerification: (challengeId: string) => { ok: boolean; error?: string };
  changeVerificationLanguage: (
    challengeId: string,
    language: DriverLanguage
  ) => void;
  verifyDriverOtpOnly: (params: {
    token: string;
    otp: string;
  }) => { ok: boolean; message: string; shipmentId?: string };
  confirmDriverPickup: (token: string) => {
    ok: boolean;
    message: string;
  };
  confirmVoiceCallOtp: (params: {
    challengeId: string;
    spokenOtp: string;
    detectedLocation?: {
      lat: number;
      lng: number;
      accuracyMeters: number;
      source: "BROWSER_GEOLOCATION" | "SIMULATED_GPS";
    };
  }) => { ok: boolean; message: string; trackingToken?: string };
  confirmShipmentPickup: (shipmentId: string) => void;
  verifyDriverOtpAndConfirmPickup: (params: {
    token: string;
    otp: string;
    confirmPickup: boolean;
  }) => { ok: boolean; message: string; shipmentId?: string };

  // Actions — Driver Consent GPS & Simulation
  grantLocationConsent: (token: string) => { ok: boolean; message: string };
  denyLocationConsent: (token: string, reason: string) => void;
  submitDriverLocation: (params: {
    token: string;
    lat: number;
    lng: number;
    accuracyMeters: number;
    speedKmh: number | null;
    headingDeg: number | null;
    source: "BROWSER_GEOLOCATION" | "SIMULATED_GPS" | "VEHICLE_HARDWARE";
  }) => { ok: boolean; message: string };
  tickGpsSimulation: () => void;

  // Actions — Delays & Notifications
  simulateShipmentDelay: (
    shipmentId: string,
    reason?: string,
    delayMinutes?: number
  ) => void;
  resolveDelayEvent: (delayEventId: string) => void;
  runDelayScan: () => number;
  dispatchCustomerNotification: (params: {
    shipment: Shipment;
    type: NotificationType;
    eventKey: string;
    message: string;
  }) => void;
}

function buildInitialState() {
  const seed = createSeedDataset();
  return {
    ...seed,
    session: {
      authenticated: true,
      userId: "usr_ops_01",
      name: "Nithish",
      email: "nithish@logicore.example",
      role: "OPERATIONS_MANAGER" as UserRole,
      organizationId: seed.organization.id,
      mfaVerified: true,
      loggedInAt: new Date().toISOString(),
    },
    integrationMode: "simulation" as const,
    mapProvider: getDefaultMapProvider(),
    simulationRunning: true,
    simulationSpeed: 1 as const,
    lastTickAt: new Date().toISOString(),
    toasts: [] as ToastItem[],
    commandPaletteOpen: false,
  };
}

function canTransitionStatus(from: ShipmentStatus, to: ShipmentStatus): boolean {
  if (from === to) return true;
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

function getSafeStorage(): StateStorage {
  if (
    typeof window !== "undefined" &&
    window.localStorage &&
    typeof window.localStorage.setItem === "function"
  ) {
    return window.localStorage;
  }
  return noopStorage;
}

export const useLogisticsStore = create<LogisticsState>()(
  persist(
    (set, get) => ({
      ...buildInitialState(),

      setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
      setMapProvider: (provider) => {
        set({ mapProvider: provider });
        get().addToast({
          title: "Map Provider Switched",
          description: `Active map provider updated to ${provider.toUpperCase()}.`,
          variant: "default",
        });
      },
      setIntegrationMode: (mode) => set({ integrationMode: mode }),
      setSimulationRunning: (running) => set({ simulationRunning: running }),
      setSimulationSpeed: (speed) => set({ simulationSpeed: speed }),

      addToast: (toast) => {
        const id = `tst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
        if (typeof window !== "undefined") {
          setTimeout(() => {
            get().dismissToast(id);
          }, 4800);
        }
      },

      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      resetDemoData: () => {
        const fresh = buildInitialState();
        set({
          ...fresh,
          toasts: [
            {
              id: `tst_reset_${Date.now()}`,
              title: "Demo Dataset Restored",
              description:
                "All 3 warehouses, 20 drivers, 15 vehicles, and 50 shipments reset to clean baseline.",
              variant: "success",
            },
          ],
        });
      },

      login: ({ email, name, role }) => {
        const now = new Date().toISOString();
        const userId = `usr_${Date.now().toString(36)}`;
        set((s) => ({
          session: {
            authenticated: true,
            userId,
            name,
            email,
            role,
            organizationId: s.organization.id,
            mfaVerified: true,
            loggedInAt: now,
          },
          auditLogs: [
            {
              id: `aud_${Date.now()}`,
              timestamp: now,
              actorId: userId,
              actorName: name,
              actorRole: role,
              action: "USER_LOGIN",
              entityType: "AUTH",
              entityId: userId,
              summary: `${name} (${role}) authenticated in Demo Control Mode.`,
              ipOrOrigin: "web-console",
            },
            ...s.auditLogs,
          ],
        }));
      },

      verifyAuthMfa: (code) => {
        const clean = code.trim();
        if (!/^\d{4,6}$/.test(clean)) return false;
        set((s) => ({
          session: s.session ? { ...s.session, mfaVerified: true } : null,
        }));
        return true;
      },

      logout: () => set({ session: null }),

      createShipment: (payload) => {
        const state = get();
        const now = new Date().toISOString();
        const id = `shp_${Date.now().toString(36)}`;
        const trackingId = generateTrackingId();
        const wh = state.warehouses.find((w) => w.id === payload.warehouseId);

        const waypoints = [
          { lat: payload.pickupLat, lng: payload.pickupLng },
          interpolatePoint(
            { lat: payload.pickupLat, lng: payload.pickupLng },
            { lat: payload.deliveryLat, lng: payload.deliveryLng },
            0.35
          ),
          interpolatePoint(
            { lat: payload.pickupLat, lng: payload.pickupLng },
            { lat: payload.deliveryLat, lng: payload.deliveryLng },
            0.7
          ),
          { lat: payload.deliveryLat, lng: payload.deliveryLng },
        ];

        const newShipment: Shipment = {
          id,
          organizationId: state.organization.id,
          orderId: payload.orderId,
          trackingId,
          customer: {
            id: `cus_${Date.now().toString(36)}`,
            name: payload.customerName,
            mobile: payload.customerMobile,
            email: payload.customerEmail,
          },
          warehouseId: payload.warehouseId,
          pickupLocation: {
            lat: payload.pickupLat,
            lng: payload.pickupLng,
            address: payload.pickupAddress,
            city: payload.pickupCity,
            state: payload.pickupState ?? wh?.state ?? "Tamil Nadu",
          },
          deliveryLocation: {
            lat: payload.deliveryLat,
            lng: payload.deliveryLng,
            address: payload.deliveryAddress,
            city: payload.deliveryCity,
            state: payload.deliveryState ?? "Tamil Nadu",
          },
          parcelCategory: payload.parcelCategory,
          parcelQuantity: payload.parcelQuantity,
          parcelWeightKg: payload.parcelWeightKg,
          priority: payload.priority,
          status:
            payload.assignedDriverId && payload.assignedVehicleId
              ? "CREATED"
              : "AWAITING_ASSIGNMENT",
          scheduledDispatchAt: payload.scheduledDispatchAt,
          expectedDeliveryAt: payload.expectedDeliveryAt,
          revisedEtaAt: null,
          deliveredAt: null,
          assignedDriverId: null,
          assignedVehicleId: null,
          activeAssignmentId: null,
          specialInstructions: payload.specialInstructions,
          routeProgress: 0,
          routeWaypoints: waypoints,
          currentLocation: {
            lat: payload.pickupLat,
            lng: payload.pickupLng,
            speedKmh: 0,
            headingDeg: computeBearingDeg(
              { lat: payload.pickupLat, lng: payload.pickupLng },
              { lat: payload.deliveryLat, lng: payload.deliveryLng }
            ),
            accuracyMeters: 10,
            updatedAt: now,
            source: "SIMULATED_GPS",
          },
          delayReason: null,
          createdAt: now,
          updatedAt: now,
        };

        const createdEvent: ShipmentEvent = {
          id: `evt_${Date.now()}`,
          shipmentId: id,
          type: "SHIPMENT_CREATED",
          title: "Shipment Created",
          description: `Registered ${trackingId} at ${wh?.name ?? payload.pickupCity} → ${payload.deliveryCity}.`,
          actor: state.session?.name ?? "Admin",
          timestamp: now,
        };

        const auditEntry: AuditLog = {
          id: `aud_${Date.now()}`,
          timestamp: now,
          actorId: state.session?.userId ?? "system",
          actorName: state.session?.name ?? "Admin",
          actorRole: state.session?.role ?? "ADMIN",
          action: "CREATE_SHIPMENT",
          entityType: "SHIPMENT",
          entityId: trackingId,
          summary: `Created shipment ${trackingId} for order ${payload.orderId}.`,
          ipOrOrigin: "admin-portal",
        };

        set((s) => ({
          shipments: [newShipment, ...s.shipments],
          events: [createdEvent, ...s.events],
          auditLogs: [auditEntry, ...s.auditLogs],
        }));

        // Customer creation notification (deduplicated)
        get().dispatchCustomerNotification({
          shipment: newShipment,
          type: "SHIPMENT_CREATED",
          eventKey: `${id}:CREATED`,
          message: `Your shipment ${trackingId} (${payload.orderId}) has been registered at ${wh?.name ?? payload.pickupCity}. Track live updates with ID ${trackingId}.`,
        });

        let trackingToken: string | undefined;
        let challengeId: string | undefined;

        if (payload.assignedDriverId && payload.assignedVehicleId) {
          const res = get().assignDriverAndVehicle(id, {
            driverId: payload.assignedDriverId,
            vehicleId: payload.assignedVehicleId,
          });
          trackingToken = res.trackingToken;
          challengeId = res.challengeId;
        }

        get().addToast({
          title: `Shipment ${trackingId} Created`,
          description:
            payload.assignedDriverId
              ? "Driver assigned & multilingual AI voice verification initiated."
              : "Shipment queued for driver and vehicle allocation.",
          variant: "success",
        });

        return { shipment: newShipment, trackingToken, challengeId };
      },

      updateShipment: (shipmentId, patch) => {
        const now = new Date().toISOString();
        set((s) => ({
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId ? { ...sh, ...patch, updatedAt: now } : sh
          ),
        }));
        get().addToast({
          title: "Shipment Updated",
          description: "Shipment metadata saved.",
          variant: "success",
        });
      },

      cancelShipment: (shipmentId, reason) => {
        const state = get();
        const shipment = state.shipments.find((s) => s.id === shipmentId);
        if (!shipment) return;
        if (!canTransitionStatus(shipment.status, "CANCELLED")) {
          get().addToast({
            title: "Cannot Cancel Shipment",
            description: `Shipment in ${shipment.status} state cannot be cancelled.`,
            variant: "error",
          });
          return;
        }

        const now = new Date().toISOString();
        set((s) => ({
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId
              ? { ...sh, status: "CANCELLED", updatedAt: now }
              : sh
          ),
          assignments: s.assignments.map((a) =>
            a.shipmentId === shipmentId &&
            (a.status === "ACTIVE" || a.status === "PENDING_VERIFICATION" || a.status === "PENDING_HANDOVER")
              ? { ...a, status: "REVOKED", endedAt: now }
              : a
          ),
          drivers: s.drivers.map((d) =>
            d.currentShipmentId === shipmentId
              ? {
                  ...d,
                  currentShipmentId: null,
                  assignedVehicleId: null,
                  availability: d.active ? "AVAILABLE" : "INACTIVE",
                }
              : d
          ),
          vehicles: s.vehicles.map((v) =>
            v.currentShipmentId === shipmentId
              ? {
                  ...v,
                  currentShipmentId: null,
                  assignedDriverId: null,
                  availability: "AVAILABLE",
                }
              : v
          ),
          events: [
            {
              id: `evt_cancel_${Date.now()}`,
              shipmentId,
              type: "CANCELLED",
              title: "Shipment Cancelled",
              description: reason || "Cancelled by operations dispatcher.",
              actor: state.session?.name ?? "Admin",
              timestamp: now,
            },
            ...s.events,
          ],
          auditLogs: [
            {
              id: `aud_cancel_${Date.now()}`,
              timestamp: now,
              actorId: state.session?.userId ?? "system",
              actorName: state.session?.name ?? "Admin",
              actorRole: state.session?.role ?? "ADMIN",
              action: "CANCEL_SHIPMENT",
              entityType: "SHIPMENT",
              entityId: shipment.trackingId,
              summary: `Cancelled ${shipment.trackingId}: ${reason}`,
              ipOrOrigin: "admin-portal",
            },
            ...s.auditLogs,
          ],
        }));

        get().addToast({
          title: `Shipment ${shipment.trackingId} Cancelled`,
          description: "Driver and vehicle released back to available pool.",
          variant: "warning",
        });
      },

      markShipmentDelivered: (shipmentId) => {
        const state = get();
        const shipment = state.shipments.find((s) => s.id === shipmentId);
        if (!shipment) return;
        const now = new Date().toISOString();

        set((s) => ({
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId
              ? {
                  ...sh,
                  status: "DELIVERED",
                  routeProgress: 1,
                  deliveredAt: now,
                  updatedAt: now,
                  currentLocation: {
                    lat: sh.deliveryLocation.lat,
                    lng: sh.deliveryLocation.lng,
                    speedKmh: 0,
                    headingDeg: 0,
                    accuracyMeters: 8,
                    updatedAt: now,
                    source: sh.currentLocation?.source ?? "SIMULATED_GPS",
                  },
                }
              : sh
          ),
          assignments: s.assignments.map((a) =>
            a.id === shipment.activeAssignmentId
              ? { ...a, status: "COMPLETED", endedAt: now }
              : a
          ),
          drivers: s.drivers.map((d) =>
            d.id === shipment.assignedDriverId
              ? {
                  ...d,
                  currentShipmentId: null,
                  assignedVehicleId: null,
                  availability: d.active ? "AVAILABLE" : "INACTIVE",
                  completedShipments: d.completedShipments + 1,
                }
              : d
          ),
          vehicles: s.vehicles.map((v) =>
            v.id === shipment.assignedVehicleId
              ? {
                  ...v,
                  currentShipmentId: null,
                  assignedDriverId: null,
                  availability: "AVAILABLE",
                  lastKnownLocation: {
                    lat: shipment.deliveryLocation.lat,
                    lng: shipment.deliveryLocation.lng,
                    label: shipment.deliveryLocation.city,
                  },
                }
              : v
          ),
          delayEvents: s.delayEvents.map((de) =>
            de.shipmentId === shipmentId && !de.resolved
              ? { ...de, resolved: true, resolvedAt: now }
              : de
          ),
          events: [
            {
              id: `evt_deliv_${Date.now()}`,
              shipmentId,
              type: "DELIVERED",
              title: "Delivered Successfully",
              description: `Confirmed delivery at ${shipment.deliveryLocation.address}. Location collection stopped.`,
              actor: state.session?.name ?? "Driver / Operations",
              timestamp: now,
            },
            ...s.events,
          ],
          auditLogs: [
            {
              id: `aud_deliv_${Date.now()}`,
              timestamp: now,
              actorId: state.session?.userId ?? "system",
              actorName: state.session?.name ?? "Operations",
              actorRole: state.session?.role ?? "ADMIN",
              action: "MARK_DELIVERED",
              entityType: "SHIPMENT",
              entityId: shipment.trackingId,
              summary: `Marked ${shipment.trackingId} delivered; GPS collection terminated.`,
              ipOrOrigin: "admin-portal",
            },
            ...s.auditLogs,
          ],
        }));

        const updated = get().shipments.find((s) => s.id === shipmentId);
        if (updated) {
          get().dispatchCustomerNotification({
            shipment: updated,
            type: "SHIPMENT_DELIVERED",
            eventKey: `${shipmentId}:DELIVERED`,
            message: `Your shipment ${updated.trackingId} has been delivered to ${updated.deliveryLocation.city}.`,
          });
        }

        get().addToast({
          title: `${shipment.trackingId} Delivered`,
          description: "Analytics updated, driver & vehicle released, GPS stopped.",
          variant: "success",
        });
      },

      markShipmentDeliveryFailed: (shipmentId, reason) => {
        const state = get();
        const shipment = state.shipments.find((s) => s.id === shipmentId);
        if (!shipment) return;
        const now = new Date().toISOString();

        set((s) => ({
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId
              ? { ...sh, status: "DELIVERY_FAILED", updatedAt: now, delayReason: reason }
              : sh
          ),
          events: [
            {
              id: `evt_dfail_${Date.now()}`,
              shipmentId,
              type: "DELIVERY_FAILED",
              title: "Delivery Unsuccessful",
              description: reason,
              actor: state.session?.name ?? "Operations",
              timestamp: now,
            },
            ...s.events,
          ],
        }));

        get().dispatchCustomerNotification({
          shipment,
          type: "DELIVERY_UNSUCCESSFUL",
          eventKey: `${shipmentId}:DELIVERY_FAILED_${Date.now()}`,
          message: `Delivery attempt for shipment ${shipment.trackingId} could not be completed (${reason}). Our dispatch team will reschedule.`,
        });
      },

      addDriver: (input) => {
        const now = new Date().toISOString();
        const id = `DRV-${String(get().drivers.length + 1).padStart(3, "0")}`;
        const driver: Driver = {
          ...input,
          id,
          organizationId: get().organization.id,
          assignedVehicleId: null,
          currentShipmentId: null,
          availability: input.active ? "AVAILABLE" : "INACTIVE",
          verificationStatus: "NOT_STARTED",
          lastKnownLocation: null,
          lastLocationUpdate: now,
          completedShipments: 0,
          onTimeRate: 100,
        };
        set((s) => ({
          drivers: [driver, ...s.drivers],
          auditLogs: [
            {
              id: `aud_drv_${Date.now()}`,
              timestamp: now,
              actorId: s.session?.userId ?? "admin",
              actorName: s.session?.name ?? "Admin",
              actorRole: s.session?.role ?? "ADMIN",
              action: "ADD_DRIVER",
              entityType: "DRIVER",
              entityId: id,
              summary: `Registered driver ${driver.fullName} (${driver.preferredLanguage}).`,
              ipOrOrigin: "admin-portal",
            },
            ...s.auditLogs,
          ],
        }));
        get().addToast({
          title: `Driver ${driver.fullName} Added`,
          description: `Preferred voice language: ${driver.preferredLanguage}.`,
          variant: "success",
        });
        return driver;
      },

      updateDriver: (driverId, patch) => {
        set((s) => ({
          drivers: s.drivers.map((d) =>
            d.id === driverId ? { ...d, ...patch } : d
          ),
        }));
        get().addToast({
          title: "Driver Profile Updated",
          variant: "success",
        });
      },

      toggleDriverActive: (driverId) => {
        const driver = get().drivers.find((d) => d.id === driverId);
        if (!driver) return;
        if (driver.currentShipmentId) {
          get().addToast({
            title: "Active Shipment Conflict",
            description:
              "Reassign the driver's active shipment before deactivating.",
            variant: "error",
          });
          return;
        }
        const nextActive = !driver.active;
        set((s) => ({
          drivers: s.drivers.map((d) =>
            d.id === driverId
              ? {
                  ...d,
                  active: nextActive,
                  availability: nextActive ? "AVAILABLE" : "INACTIVE",
                }
              : d
          ),
        }));
        get().addToast({
          title: nextActive ? "Driver Activated" : "Driver Deactivated",
          description: driver.fullName,
          variant: "default",
        });
      },

      addVehicle: (input) => {
        const id = `VEH-${String(get().vehicles.length + 1).padStart(3, "0")}`;
        const vehicle: Vehicle = {
          ...input,
          id,
          organizationId: get().organization.id,
          assignedDriverId: null,
          currentShipmentId: null,
          lastKnownLocation: { lat: 13.1143, lng: 80.1548, label: "Chennai Hub" },
        };
        set((s) => ({ vehicles: [vehicle, ...s.vehicles] }));
        get().addToast({
          title: `Vehicle ${vehicle.registrationNumber} Added`,
          description: `${vehicle.vehicleType} (${vehicle.capacityKg} kg)`,
          variant: "success",
        });
        return vehicle;
      },

      updateVehicle: (vehicleId, patch) => {
        set((s) => ({
          vehicles: s.vehicles.map((v) =>
            v.id === vehicleId ? { ...v, ...patch } : v
          ),
        }));
        get().addToast({
          title: "Vehicle Updated",
          variant: "success",
        });
      },

      assignDriverAndVehicle: (shipmentId, payload) => {
        const state = get();
        const shipment = state.shipments.find((s) => s.id === shipmentId);
        const driver = state.drivers.find((d) => d.id === payload.driverId);
        const vehicle = state.vehicles.find((v) => v.id === payload.vehicleId);

        if (!shipment || !driver || !vehicle) {
          return { ok: false, error: "Invalid shipment, driver, or vehicle selection." };
        }
        if (!driver.active || driver.currentShipmentId) {
          return {
            ok: false,
            error: `Driver ${driver.fullName} is currently unavailable or assigned to another active shipment.`,
          };
        }
        if (vehicle.availability !== "AVAILABLE" || vehicle.currentShipmentId) {
          return {
            ok: false,
            error: `Vehicle ${vehicle.registrationNumber} is currently unavailable or in use.`,
          };
        }

        const now = new Date().toISOString();
        const assignmentId = `asg_${Date.now().toString(36)}`;
        const trackingToken = generateSecureToken("trk");
        const tokenExpiry = new Date(Date.now() + 12 * 3600 * 1000).toISOString();

        const newAssignment: DriverAssignment = {
          id: assignmentId,
          shipmentId,
          driverId: driver.id,
          vehicleId: vehicle.id,
          status: "PENDING_VERIFICATION",
          trackingToken,
          trackingTokenExpiresAt: tokenExpiry,
          locationConsentGranted: false,
          replacesAssignmentId: null,
          reassignmentReason: null,
          assignedAt: now,
          activatedAt: null,
          endedAt: null,
          assignedBy: state.session?.name ?? "Dispatcher",
        };

        set((s) => ({
          assignments: [newAssignment, ...s.assignments],
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId
              ? {
                  ...sh,
                  assignedDriverId: driver.id,
                  assignedVehicleId: vehicle.id,
                  activeAssignmentId: assignmentId,
                  status: "DRIVER_ASSIGNED",
                  updatedAt: now,
                }
              : sh
          ),
          drivers: s.drivers.map((d) =>
            d.id === driver.id
              ? {
                  ...d,
                  assignedVehicleId: vehicle.id,
                  currentShipmentId: shipmentId,
                  availability: "VERIFICATION_PENDING",
                  verificationStatus: "PENDING",
                }
              : d
          ),
          vehicles: s.vehicles.map((v) =>
            v.id === vehicle.id
              ? {
                  ...v,
                  assignedDriverId: driver.id,
                  currentShipmentId: shipmentId,
                  availability: "IN_USE",
                }
              : v
          ),
          events: [
            {
              id: `evt_asg_${Date.now()}`,
              shipmentId,
              type: "DRIVER_ASSIGNED",
              title: "Driver & Vehicle Assigned",
              description: `Assigned ${driver.fullName} with vehicle ${vehicle.registrationNumber}.`,
              actor: state.session?.name ?? "Admin",
              timestamp: now,
            },
            ...s.events,
          ],
        }));

        const verif = get().initiateVerification(
          shipmentId,
          assignmentId,
          payload.language ?? driver.preferredLanguage
        );

        return {
          ok: true,
          trackingToken,
          challengeId: verif?.challengeId,
        };
      },

      reassignDriver: (shipmentId, payload) => {
        const state = get();
        const shipment = state.shipments.find((s) => s.id === shipmentId);
        const newDriver = state.drivers.find((d) => d.id === payload.newDriverId);

        if (!shipment || !newDriver) {
          return { ok: false, error: "Shipment or replacement driver not found." };
        }
        if (!newDriver.active || newDriver.currentShipmentId) {
          return {
            ok: false,
            error: `${newDriver.fullName} is not eligible (already assigned or inactive).`,
          };
        }

        // Preserve existing vehicle unless explicitly changed
        const vehicleId = payload.vehicleId || shipment.assignedVehicleId;
        if (!vehicleId) {
          return { ok: false, error: "No vehicle associated with this shipment." };
        }

        const now = new Date().toISOString();
        const previousAssignmentId = shipment.activeAssignmentId;
        const newAssignmentId = `asg_rep_${Date.now().toString(36)}`;
        const trackingToken = generateSecureToken("trk");
        const tokenExpiry = new Date(Date.now() + 12 * 3600 * 1000).toISOString();

        const pendingAssignment: DriverAssignment = {
          id: newAssignmentId,
          shipmentId,
          driverId: newDriver.id,
          vehicleId,
          status: "PENDING_HANDOVER",
          trackingToken,
          trackingTokenExpiresAt: tokenExpiry,
          locationConsentGranted: false,
          replacesAssignmentId: previousAssignmentId,
          reassignmentReason: payload.reason,
          assignedAt: now,
          activatedAt: null,
          endedAt: null,
          assignedBy: state.session?.name ?? "Operations Manager",
        };

        // Keep shipment ID, tracking ID, vehicle ID, and historical events intact.
        // Mark explicit pending handover state until replacement OTP verification succeeds.
        set((s) => ({
          assignments: [pendingAssignment, ...s.assignments],
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId
              ? {
                  ...sh,
                  status: "DRIVER_REPLACEMENT_PENDING",
                  updatedAt: now,
                }
              : sh
          ),
          drivers: s.drivers.map((d) =>
            d.id === newDriver.id
              ? {
                  ...d,
                  availability: "VERIFICATION_PENDING",
                  verificationStatus: "PENDING",
                }
              : d
          ),
          events: [
            {
              id: `evt_re_${Date.now()}`,
              shipmentId,
              type: "DRIVER_REASSIGNED",
              title: "Driver Replacement Initiated (Pending Handover)",
              description: `Replacement driver ${newDriver.fullName} nominated. Reason: ${payload.reason}. Vehicle ${vehicleId} retained.`,
              actor: state.session?.name ?? "Admin",
              timestamp: now,
            },
            ...s.events,
          ],
          auditLogs: [
            {
              id: `aud_re_${Date.now()}`,
              timestamp: now,
              actorId: state.session?.userId ?? "admin",
              actorName: state.session?.name ?? "Admin",
              actorRole: state.session?.role ?? "ADMIN",
              action: "INITIATE_DRIVER_REPLACEMENT",
              entityType: "ASSIGNMENT",
              entityId: shipment.trackingId,
              summary: `Initiated replacement handover to ${newDriver.fullName} while keeping tracking ID ${shipment.trackingId} and vehicle ${vehicleId}.`,
              ipOrOrigin: "admin-portal",
            },
            ...s.auditLogs,
          ],
        }));

        const verif = get().initiateVerification(
          shipmentId,
          newAssignmentId,
          payload.language ?? newDriver.preferredLanguage
        );

        get().addToast({
          title: "Driver Handover Challenge Sent",
          description: `${newDriver.fullName} must verify OTP before previous driver's tracking token is revoked.`,
          variant: "warning",
        });

        return {
          ok: true,
          trackingToken,
          challengeId: verif?.challengeId,
        };
      },

      initiateVerification: (shipmentId, assignmentId, languageOverride) => {
        const state = get();
        const shipment = state.shipments.find((s) => s.id === shipmentId);
        const assignment = state.assignments.find((a) => a.id === assignmentId);
        if (!shipment || !assignment) return null;

        const driver = state.drivers.find((d) => d.id === assignment.driverId);
        if (!driver) return null;

        const language = languageOverride ?? driver.preferredLanguage;
        const now = new Date();
        const nowIso = now.toISOString();
        const challengeId = `chk_${Date.now().toString(36)}`;
        const otp = generateOtpCode();
        const expiresAt = new Date(
          now.getTime() + OTP_POLICY.ttlSeconds * 1000
        ).toISOString();

        const challenge: VerificationChallenge = {
          id: challengeId,
          shipmentId,
          assignmentId,
          driverId: driver.id,
          language,
          otpHash: hashOtpForDemo(otp, challengeId),
          demoHintOtp: state.integrationMode === "simulation" ? otp : undefined,
          status: "PENDING",
          attempts: 0,
          maxAttempts: OTP_POLICY.maxAttempts,
          resendCount: 0,
          lastSentAt: nowIso,
          expiresAt,
          verifiedAt: null,
          pickupConfirmed: false,
          isSimulation: state.integrationMode === "simulation",
        };

        const script = buildVoiceVerificationScript({
          language,
          trackingId: shipment.trackingId,
          otp,
        });

        const voiceCall: VoiceCall = {
          id: `call_${Date.now().toString(36)}`,
          shipmentId,
          challengeId,
          driverId: driver.id,
          driverName: driver.fullName,
          maskedMobile: maskMobile(driver.mobile),
          language,
          provider: "EXOTEL_SIM",
          callStatus: "ANSWERED",
          durationSeconds: 32,
          retryCount: 0,
          smsDeliveryStatus: "DELIVERED",
          transcriptPreview: script,
          initiatedAt: nowIso,
          completedAt: nowIso,
          isSimulation: true,
        };

        const verificationUrl = `/driver/verify/${assignment.trackingToken}`;
        const smsText = buildDriverSmsMessage({
          language,
          trackingId: shipment.trackingId,
          otp: "••••",
          verificationUrl,
        });

        const smsNotification: Notification = {
          id: `ntf_sms_${Date.now().toString(36)}`,
          shipmentId,
          shipmentTrackingId: shipment.trackingId,
          eventKey: `${challengeId}:INITIAL_SMS`,
          recipientName: driver.fullName,
          recipientMaskedContact: maskMobile(driver.mobile),
          type: "SHIPMENT_CREATED",
          channel: "SMS",
          message: smsText,
          status: "DELIVERED",
          timestamp: nowIso,
          isSimulation: true,
        };

        set((s) => ({
          challenges: [challenge, ...s.challenges],
          voiceCalls: [voiceCall, ...s.voiceCalls],
          notifications: [smsNotification, ...s.notifications],
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId && sh.status !== "DRIVER_REPLACEMENT_PENDING"
              ? { ...sh, status: "OTP_VERIFICATION_PENDING", updatedAt: nowIso }
              : sh
          ),
          events: [
            {
              id: `evt_vreq_${Date.now()}`,
              shipmentId,
              type: "VERIFICATION_REQUESTED",
              title: `AI Voice Call & SMS Sent (${language})`,
              description: `Simulated ${language} voice call placed to ${maskMobile(driver.mobile)} with secure verification link.`,
              actor: "AI Voice Verification Engine",
              timestamp: nowIso,
            },
            ...s.events,
          ],
        }));

        return { challengeId, trackingToken: assignment.trackingToken };
      },

      retryVoiceCall: (challengeId) => {
        const state = get();
        const challenge = state.challenges.find((c) => c.id === challengeId);
        if (!challenge) return;
        const shipment = state.shipments.find((s) => s.id === challenge.shipmentId);
        const driver = state.drivers.find((d) => d.id === challenge.driverId);
        if (!shipment || !driver) return;

        const nowIso = new Date().toISOString();
        const otp = challenge.demoHintOtp || "••••";
        const newCall: VoiceCall = {
          id: `call_retry_${Date.now().toString(36)}`,
          shipmentId: shipment.id,
          challengeId,
          driverId: driver.id,
          driverName: driver.fullName,
          maskedMobile: maskMobile(driver.mobile),
          language: challenge.language,
          provider: "EXOTEL_SIM",
          callStatus: "ANSWERED",
          durationSeconds: 29,
          retryCount:
            state.voiceCalls.filter((v) => v.challengeId === challengeId).length,
          smsDeliveryStatus: "DELIVERED",
          transcriptPreview: buildVoiceVerificationScript({
            language: challenge.language,
            trackingId: shipment.trackingId,
            otp,
          }),
          initiatedAt: nowIso,
          completedAt: nowIso,
          isSimulation: true,
        };

        set((s) => ({
          voiceCalls: [newCall, ...s.voiceCalls],
          events: [
            {
              id: `evt_vretry_${Date.now()}`,
              shipmentId: shipment.id,
              type: "VOICE_CALL_LOGGED",
              title: `Voice Call Retried (${challenge.language})`,
              description: `Automated retry call answered by ${driver.fullName}.`,
              actor: "AI Voice Engine",
              timestamp: nowIso,
            },
            ...s.events,
          ],
        }));

        get().addToast({
          title: "Voice Call Retry Dispatched (Demo)",
          description: `${challenge.language} voice prompt delivered to ${driver.fullName}.`,
          variant: "success",
        });
      },

      resendSmsVerification: (challengeId) => {
        const state = get();
        const challenge = state.challenges.find((c) => c.id === challengeId);
        if (!challenge) return { ok: false, error: "Challenge not found." };

        const secondsSinceLast =
          (Date.now() - new Date(challenge.lastSentAt).getTime()) / 1000;
        if (secondsSinceLast < OTP_POLICY.resendCooldownSeconds) {
          const wait = Math.ceil(
            OTP_POLICY.resendCooldownSeconds - secondsSinceLast
          );
          get().addToast({
            title: "Resend Cooldown Active",
            description: `Please wait ${wait}s before resending OTP.`,
            variant: "warning",
          });
          return { ok: false, error: `Cooldown active (${wait}s remaining).` };
        }

        const shipment = state.shipments.find((s) => s.id === challenge.shipmentId);
        const driver = state.drivers.find((d) => d.id === challenge.driverId);
        const assignment = state.assignments.find(
          (a) => a.id === challenge.assignmentId
        );
        if (!shipment || !driver || !assignment) {
          return { ok: false, error: "Related records missing." };
        }

        const newOtp = generateOtpCode();
        const now = new Date();
        const nowIso = now.toISOString();
        const expiresAt = new Date(
          now.getTime() + OTP_POLICY.ttlSeconds * 1000
        ).toISOString();

        set((s) => ({
          challenges: s.challenges.map((c) =>
            c.id === challengeId
              ? {
                  ...c,
                  otpHash: hashOtpForDemo(newOtp, challengeId),
                  demoHintOtp:
                    s.integrationMode === "simulation" ? newOtp : undefined,
                  status: "PENDING",
                  attempts: 0,
                  resendCount: c.resendCount + 1,
                  lastSentAt: nowIso,
                  expiresAt,
                }
              : c
          ),
          notifications: [
            {
              id: `ntf_resms_${Date.now()}`,
              shipmentId: shipment.id,
              shipmentTrackingId: shipment.trackingId,
              eventKey: `${challengeId}:RESEND_${challenge.resendCount + 1}`,
              recipientName: driver.fullName,
              recipientMaskedContact: maskMobile(driver.mobile),
              type: "SHIPMENT_CREATED",
              channel: "SMS",
              message: buildDriverSmsMessage({
                language: challenge.language,
                trackingId: shipment.trackingId,
                otp: "••••",
                verificationUrl: `/driver/verify/${assignment.trackingToken}`,
              }),
              status: "DELIVERED",
              timestamp: nowIso,
              isSimulation: true,
            },
            ...s.notifications,
          ],
        }));

        get().addToast({
          title: "Fresh OTP & SMS Dispatched",
          description: `New 5-minute OTP generated for ${shipment.trackingId}.`,
          variant: "success",
        });

        return { ok: true };
      },

      changeVerificationLanguage: (challengeId, language) => {
        const challenge = get().challenges.find((c) => c.id === challengeId);
        if (!challenge) return;
        const shipment = get().shipments.find((s) => s.id === challenge.shipmentId);
        set((s) => ({
          challenges: s.challenges.map((c) =>
            c.id === challengeId ? { ...c, language } : c
          ),
          drivers: s.drivers.map((d) =>
            d.id === challenge.driverId ? { ...d, preferredLanguage: language } : d
          ),
        }));
        if (shipment) {
          get().retryVoiceCall(challengeId);
        }
      },

      verifyDriverOtpOnly: ({ token, otp }) => {
        const state = get();
        const assignment = state.assignments.find((a) => a.trackingToken === token);
        if (!assignment) {
          return { ok: false, message: "Invalid or unknown verification link." };
        }
        if (assignment.status === "REVOKED" || assignment.status === "REPLACED") {
          return {
            ok: false,
            message: "This assignment link is no longer active.",
          };
        }
        if (new Date(assignment.trackingTokenExpiresAt).getTime() < Date.now()) {
          return {
            ok: false,
            message: "Verification link has expired. Request a new code.",
          };
        }
        const challenge = state.challenges.find(
          (c) => c.assignmentId === assignment.id
        );
        if (!challenge) {
          return { ok: false, message: "No active verification challenge found." };
        }
        if (challenge.status === "LOCKED" || challenge.attempts >= challenge.maxAttempts) {
          return {
            ok: false,
            message: "Maximum attempts reached. Contact dispatch support.",
          };
        }
        if (new Date(challenge.expiresAt).getTime() < Date.now()) {
          set((s) => ({
            challenges: s.challenges.map((c) =>
              c.id === challenge.id ? { ...c, status: "EXPIRED" } : c
            ),
          }));
          return { ok: false, message: "Code expired. Request a fresh code." };
        }

        const expectedHash = challenge.otpHash;
        const enteredHash = hashOtpForDemo(otp.trim(), challenge.id);
        const now = new Date().toISOString();

        if (enteredHash !== expectedHash) {
          const nextAttempts = challenge.attempts + 1;
          const isLocked = nextAttempts >= challenge.maxAttempts;
          set((s) => ({
            challenges: s.challenges.map((c) =>
              c.id === challenge.id
                ? { ...c, attempts: nextAttempts, status: isLocked ? "LOCKED" : "FAILED" }
                : c
            ),
            shipments: isLocked
              ? s.shipments.map((sh) =>
                  sh.id === assignment.shipmentId
                    ? { ...sh, status: "VERIFICATION_FAILED", updatedAt: now }
                    : sh
                )
              : s.shipments,
          }));
          return {
            ok: false,
            message: isLocked
              ? "Maximum attempts reached. Dispatch notified."
              : `Incorrect code. ${challenge.maxAttempts - nextAttempts} attempts left.`,
          };
        }

        set((s) => ({
          challenges: s.challenges.map((c) =>
            c.id === challenge.id
              ? { ...c, status: "VERIFIED", verifiedAt: now }
              : c
          ),
          drivers: s.drivers.map((d) =>
            d.id === assignment.driverId
              ? { ...d, verificationStatus: "VERIFIED" }
              : d
          ),
          events: [
            {
              id: `evt_otpv_${Date.now()}`,
              shipmentId: assignment.shipmentId,
              type: "OTP_VERIFIED",
              title: "Driver Identity Verified",
              description: "Driver verified one-time code; awaiting parcel pickup confirmation.",
              actor: "Driver Mobile",
              timestamp: now,
            },
            ...s.events,
          ],
        }));

        return {
          ok: true,
          message: "Your assignment is verified.",
          shipmentId: assignment.shipmentId,
        };
      },

      confirmDriverPickup: (token) => {
        const state = get();
        const assignment = state.assignments.find((a) => a.trackingToken === token);
        if (!assignment) return { ok: false, message: "Assignment not found." };
        const challenge = state.challenges.find(
          (c) => c.assignmentId === assignment.id
        );
        if (!challenge || challenge.status !== "VERIFIED") {
          return { ok: false, message: "Verify your code before confirming pickup." };
        }
        const shipment = state.shipments.find((s) => s.id === assignment.shipmentId);
        if (!shipment) return { ok: false, message: "Shipment not found." };

        const now = new Date().toISOString();
        const isHandover = Boolean(assignment.replacesAssignmentId);
        const prevAssignment = assignment.replacesAssignmentId
          ? state.assignments.find((a) => a.id === assignment.replacesAssignmentId)
          : null;

        const nextStatus: ShipmentStatus = isHandover
          ? shipment.routeProgress > 0.8
            ? "OUT_FOR_DELIVERY"
            : "IN_TRANSIT"
          : "IN_TRANSIT";

        set((s) => ({
          challenges: s.challenges.map((c) =>
            c.id === challenge.id ? { ...c, pickupConfirmed: true } : c
          ),
          assignments: s.assignments.map((a) => {
            if (a.id === assignment.id) return { ...a, status: "ACTIVE", activatedAt: now };
            if (prevAssignment && a.id === prevAssignment.id) {
              return { ...a, status: "REPLACED", endedAt: now };
            }
            return a;
          }),
          shipments: s.shipments.map((sh) =>
            sh.id === shipment.id
              ? {
                  ...sh,
                  assignedDriverId: assignment.driverId,
                  assignedVehicleId: assignment.vehicleId,
                  activeAssignmentId: assignment.id,
                  status: nextStatus,
                  routeProgress: Math.max(sh.routeProgress, 0.06),
                  updatedAt: now,
                }
              : sh
          ),
          drivers: s.drivers.map((d) => {
            if (d.id === assignment.driverId) {
              return {
                ...d,
                assignedVehicleId: assignment.vehicleId,
                currentShipmentId: shipment.id,
                availability: "ON_DUTY",
                verificationStatus: "VERIFIED",
              };
            }
            if (prevAssignment && d.id === prevAssignment.driverId) {
              return {
                ...d,
                assignedVehicleId: null,
                currentShipmentId: null,
                availability: d.active ? "AVAILABLE" : "INACTIVE",
              };
            }
            return d;
          }),
          vehicles: s.vehicles.map((v) =>
            v.id === assignment.vehicleId
              ? {
                  ...v,
                  assignedDriverId: assignment.driverId,
                  currentShipmentId: shipment.id,
                  availability: "IN_USE",
                }
              : v
          ),
          events: [
            {
              id: `evt_pconf_${Date.now()}`,
              shipmentId: shipment.id,
              type: isHandover ? "DRIVER_REASSIGNED" : "IN_TRANSIT",
              title: isHandover
                ? "Driver Replaced — Handover Complete"
                : "Collected from Warehouse",
              description: isHandover
                ? "Replacement driver confirmed handover. Previous driver access revoked."
                : "Driver confirmed parcel pickup. Shipment is now on the way.",
              actor: "Driver Mobile",
              timestamp: now,
            },
            ...s.events,
          ],
        }));

        const updated = get().shipments.find((s) => s.id === shipment.id);
        if (updated && !isHandover) {
          get().dispatchCustomerNotification({
            shipment: updated,
            type: "SHIPMENT_DISPATCHED",
            eventKey: `${shipment.id}:DISPATCHED`,
            message: `Your shipment ${updated.trackingId} has been collected and is now on the way.`,
          });
        }

        return { ok: true, message: "Parcel pickup confirmed." };
      },

      confirmVoiceCallOtp: ({ challengeId, spokenOtp, detectedLocation }) => {
        const state = get();
        const challenge = state.challenges.find((c) => c.id === challengeId);
        if (!challenge) {
          return { ok: false, message: "Verification challenge not found." };
        }
        const assignment = state.assignments.find(
          (a) => a.id === challenge.assignmentId
        );
        const shipment = state.shipments.find(
          (s) => s.id === challenge.shipmentId
        );
        if (!assignment || !shipment) {
          return { ok: false, message: "Assignment or shipment not found." };
        }
        if (assignment.status === "REVOKED" || assignment.status === "REPLACED") {
          return { ok: false, message: "Assignment is no longer active." };
        }
        // Allow retrying even if challenge previously hit a soft FAILED state;
        // only block LOCKED or already-VERIFIED or EXPIRED.
        if (challenge.status === "LOCKED" || challenge.attempts >= challenge.maxAttempts) {
          return { ok: false, message: "Maximum verification attempts reached." };
        }
        if (challenge.status === "VERIFIED") {
          return {
            ok: true,
            message: "Your verification has been successful.",
            trackingToken: assignment.trackingToken,
          };
        }
        if (new Date(challenge.expiresAt).getTime() < Date.now()) {
          set((s) => ({
            challenges: s.challenges.map((c) =>
              c.id === challenge.id ? { ...c, status: "EXPIRED" } : c
            ),
          }));
          return { ok: false, message: "OTP expired. Resend SMS to generate a new code." };
        }

        const cleanOtp = spokenOtp.replace(/\D/g, "").slice(0, 4);
        const enteredHash = hashOtpForDemo(cleanOtp, challenge.id);
        const now = new Date().toISOString();

        if (enteredHash !== challenge.otpHash) {
          const nextAttempts = challenge.attempts + 1;
          const isLocked = nextAttempts >= challenge.maxAttempts;
          set((s) => ({
            challenges: s.challenges.map((c) =>
              c.id === challenge.id
                ? { ...c, attempts: nextAttempts, status: isLocked ? "LOCKED" : "FAILED" }
                : c
            ),
            shipments: isLocked
              ? s.shipments.map((sh) =>
                  sh.id === shipment.id
                    ? { ...sh, status: "VERIFICATION_FAILED", updatedAt: now }
                    : sh
                )
              : s.shipments,
            events: [
              {
                id: `evt_vfail_${Date.now()}`,
                shipmentId: shipment.id,
                type: "OTP_FAILED",
                title: "AI Voice OTP Mismatch",
                description: `Spoken OTP did not match (${nextAttempts}/${challenge.maxAttempts}).`,
                actor: "AI Voice Verification",
                timestamp: now,
              },
              ...s.events,
            ],
          }));
          return {
            ok: false,
            message: isLocked
              ? "Maximum OTP attempts reached."
              : `OTP did not match. ${challenge.maxAttempts - nextAttempts} attempts remaining.`,
          };
        }

        const isHandover = Boolean(assignment.replacesAssignmentId);
        const prevAssignment = assignment.replacesAssignmentId
          ? state.assignments.find((a) => a.id === assignment.replacesAssignmentId)
          : null;

        const nextStatus: ShipmentStatus = isHandover
          ? shipment.routeProgress > 0.8
            ? "OUT_FOR_DELIVERY"
            : "IN_TRANSIT"
          : "IN_TRANSIT";

        // Automatically capture driver's location immediately upon AI Voice OTP confirmation
        const initialProgress = Math.max(shipment.routeProgress, 0.06);
        const fallbackPoint = interpolatePoint(
          shipment.pickupLocation,
          shipment.deliveryLocation,
          initialProgress
        );
        const capturedLat = detectedLocation?.lat ?? fallbackPoint.lat;
        const capturedLng = detectedLocation?.lng ?? fallbackPoint.lng;
        const capturedSource = detectedLocation?.source ?? "SIMULATED_GPS";
        const capturedAccuracy = detectedLocation?.accuracyMeters ?? 12;
        const bearing = computeBearingDeg(
          shipment.pickupLocation,
          shipment.deliveryLocation
        );

        const autoLoc: LocationUpdate = {
          id: `loc_voice_${Date.now().toString(36)}`,
          shipmentId: shipment.id,
          assignmentId: assignment.id,
          driverId: assignment.driverId,
          lat: capturedLat,
          lng: capturedLng,
          accuracyMeters: capturedAccuracy,
          speedKmh: 46,
          headingDeg: bearing,
          timestamp: now,
          source: capturedSource,
        };

        set((s) => ({
          challenges: s.challenges.map((c) =>
            c.id === challenge.id
              ? {
                  ...c,
                  status: "VERIFIED",
                  verifiedAt: now,
                  pickupConfirmed: true,
                }
              : c
          ),
          voiceCalls: s.voiceCalls.map((vc) =>
            vc.challengeId === challenge.id
              ? { ...vc, callStatus: "COMPLETED", completedAt: now }
              : vc
          ),
          assignments: s.assignments.map((a) => {
            if (a.id === assignment.id) {
              return {
                ...a,
                status: "ACTIVE",
                activatedAt: now,
                locationConsentGranted: true,
              };
            }
            if (prevAssignment && a.id === prevAssignment.id) {
              return { ...a, status: "REPLACED", endedAt: now };
            }
            return a;
          }),
          locationUpdates: [autoLoc, ...s.locationUpdates.slice(0, 149)],
          shipments: s.shipments.map((sh) =>
            sh.id === shipment.id
              ? {
                  ...sh,
                  assignedDriverId: assignment.driverId,
                  assignedVehicleId: assignment.vehicleId,
                  activeAssignmentId: assignment.id,
                  status: nextStatus,
                  routeProgress: initialProgress,
                  currentLocation: {
                    lat: capturedLat,
                    lng: capturedLng,
                    speedKmh: 46,
                    headingDeg: bearing,
                    accuracyMeters: capturedAccuracy,
                    updatedAt: now,
                    source: capturedSource,
                  },
                  updatedAt: now,
                }
              : sh
          ),
          drivers: s.drivers.map((d) => {
            if (d.id === assignment.driverId) {
              return {
                ...d,
                assignedVehicleId: assignment.vehicleId,
                currentShipmentId: shipment.id,
                availability: "ON_DUTY",
                verificationStatus: "VERIFIED",
                lastKnownLocation: {
                  lat: capturedLat,
                  lng: capturedLng,
                  city: shipment.pickupLocation.city,
                },
                lastLocationUpdate: now,
              };
            }
            if (prevAssignment && d.id === prevAssignment.driverId) {
              return {
                ...d,
                assignedVehicleId: null,
                currentShipmentId: null,
                availability: d.active ? "AVAILABLE" : "INACTIVE",
              };
            }
            return d;
          }),
          vehicles: s.vehicles.map((v) =>
            v.id === assignment.vehicleId
              ? {
                  ...v,
                  assignedDriverId: assignment.driverId,
                  currentShipmentId: shipment.id,
                  availability: "IN_USE",
                  lastKnownLocation: {
                    lat: capturedLat,
                    lng: capturedLng,
                    label: "Live Tracking Started",
                  },
                }
              : v
          ),
          events: [
            {
              id: `evt_voice_ok_${Date.now()}`,
              shipmentId: shipment.id,
              type: isHandover ? "DRIVER_REASSIGNED" : "IN_TRANSIT",
              title: isHandover
                ? "Driver Replaced via AI Voice Call"
                : "OTP Confirmed in AI Call — Tracking Started",
              description: `Driver confirmed SMS OTP during ${challenge.language} AI voice call. Location tracking started automatically.`,
              actor: "AI Voice Verification",
              timestamp: now,
            },
            ...s.events,
          ],
        }));

        const updated = get().shipments.find((s) => s.id === shipment.id);
        if (updated && !isHandover) {
          get().dispatchCustomerNotification({
            shipment: updated,
            type: "SHIPMENT_DISPATCHED",
            eventKey: `${shipment.id}:DISPATCHED`,
            message: `Your shipment ${updated.trackingId} has been collected and is now on the way.`,
          });
        }

        get().addToast({
          title: `${shipment.trackingId} Verified via AI Call`,
          description: "Driver confirmed OTP and location tracking started automatically.",
          variant: "success",
        });

        return {
          ok: true,
          message: "OTP confirmed in AI call. Driver location tracking started automatically.",
          trackingToken: assignment.trackingToken,
        };
      },

      confirmShipmentPickup: (shipmentId) => {
        const sh = get().shipments.find((s) => s.id === shipmentId);
        if (!sh) return;
        const now = new Date().toISOString();
        set((s) => ({
          shipments: s.shipments.map((item) =>
            item.id === shipmentId
              ? {
                  ...item,
                  status: "IN_TRANSIT",
                  routeProgress: Math.max(item.routeProgress, 0.06),
                  updatedAt: now,
                }
              : item
          ),
          events: [
            {
              id: `evt_adm_pickup_${Date.now()}`,
              shipmentId,
              type: "IN_TRANSIT",
              title: "Collected from Warehouse",
              description: "Warehouse dispatch confirmed parcel departed for delivery.",
              actor: s.session?.name ?? "Dispatch",
              timestamp: now,
            },
            ...s.events,
          ],
        }));
        get().addToast({
          title: `${sh.trackingId} In Transit`,
          description: "Shipment marked collected and dispatched.",
          variant: "success",
        });
      },

      verifyDriverOtpAndConfirmPickup: ({ token, otp, confirmPickup }) => {
        const state = get();
        const assignment = state.assignments.find(
          (a) => a.trackingToken === token
        );
        if (!assignment) {
          return { ok: false, message: "Invalid or unknown verification link." };
        }
        if (assignment.status === "REVOKED" || assignment.status === "REPLACED") {
          return {
            ok: false,
            message:
              "This assignment link has been revoked due to driver replacement or cancellation.",
          };
        }
        if (new Date(assignment.trackingTokenExpiresAt).getTime() < Date.now()) {
          return {
            ok: false,
            message: "Verification link has expired. Request a new link from dispatch.",
          };
        }

        const challenge = state.challenges.find(
          (c) => c.assignmentId === assignment.id
        );
        if (!challenge) {
          return { ok: false, message: "No active OTP challenge found." };
        }
        if (challenge.status === "LOCKED" || challenge.attempts >= challenge.maxAttempts) {
          return {
            ok: false,
            message:
              "Maximum OTP attempts exceeded. Challenge locked for security; contact dispatch.",
          };
        }
        if (new Date(challenge.expiresAt).getTime() < Date.now()) {
          set((s) => ({
            challenges: s.challenges.map((c) =>
              c.id === challenge.id ? { ...c, status: "EXPIRED" } : c
            ),
          }));
          return {
            ok: false,
            message: "OTP expired. Request an SMS resend from dispatch.",
          };
        }
        if (!confirmPickup) {
          return {
            ok: false,
            message: "You must explicitly confirm parcel pickup / handover.",
          };
        }

        const expectedHash = challenge.otpHash;
        const enteredHash = hashOtpForDemo(otp.trim(), challenge.id);
        const now = new Date().toISOString();

        if (enteredHash !== expectedHash) {
          const nextAttempts = challenge.attempts + 1;
          const isLocked = nextAttempts >= challenge.maxAttempts;
          set((s) => ({
            challenges: s.challenges.map((c) =>
              c.id === challenge.id
                ? {
                    ...c,
                    attempts: nextAttempts,
                    status: isLocked ? "LOCKED" : "FAILED",
                  }
                : c
            ),
            shipments: isLocked
              ? s.shipments.map((sh) =>
                  sh.id === assignment.shipmentId
                    ? { ...sh, status: "VERIFICATION_FAILED", updatedAt: now }
                    : sh
                )
              : s.shipments,
            events: [
              {
                id: `evt_otp_fail_${Date.now()}`,
                shipmentId: assignment.shipmentId,
                type: "OTP_FAILED",
                title: "OTP Verification Attempt Failed",
                description: `Incorrect OTP entered (attempt ${nextAttempts}/${challenge.maxAttempts}).`,
                actor: "Driver Verification Portal",
                timestamp: now,
              },
              ...s.events,
            ],
          }));
          return {
            ok: false,
            message: isLocked
              ? "Maximum verification attempts reached. Dispatch alerted."
              : `Incorrect OTP. ${challenge.maxAttempts - nextAttempts} attempts remaining.`,
          };
        }

        // OTP matched! Check if this was a replacement handover or initial pickup
        const shipment = state.shipments.find(
          (s) => s.id === assignment.shipmentId
        );
        if (!shipment) {
          return { ok: false, message: "Shipment record missing." };
        }

        const isHandover = Boolean(assignment.replacesAssignmentId);
        const prevAssignment = assignment.replacesAssignmentId
          ? state.assignments.find((a) => a.id === assignment.replacesAssignmentId)
          : null;

        const nextStatus: ShipmentStatus = isHandover
          ? shipment.routeProgress > 0.8
            ? "OUT_FOR_DELIVERY"
            : shipment.routeProgress > 0.05
            ? "IN_TRANSIT"
            : "PICKUP_CONFIRMED"
          : "IN_TRANSIT";

        set((s) => ({
          challenges: s.challenges.map((c) =>
            c.id === challenge.id
              ? {
                  ...c,
                  status: "VERIFIED",
                  verifiedAt: now,
                  pickupConfirmed: true,
                }
              : c
          ),
          assignments: s.assignments.map((a) => {
            if (a.id === assignment.id) {
              return { ...a, status: "ACTIVE", activatedAt: now };
            }
            if (prevAssignment && a.id === prevAssignment.id) {
              // Revoke previous driver's tracking authorization immediately
              return { ...a, status: "REPLACED", endedAt: now };
            }
            return a;
          }),
          shipments: s.shipments.map((sh) =>
            sh.id === shipment.id
              ? {
                  ...sh,
                  assignedDriverId: assignment.driverId,
                  assignedVehicleId: assignment.vehicleId,
                  activeAssignmentId: assignment.id,
                  status: nextStatus,
                  routeProgress: Math.max(sh.routeProgress, 0.06),
                  updatedAt: now,
                }
              : sh
          ),
          drivers: s.drivers.map((d) => {
            if (d.id === assignment.driverId) {
              return {
                ...d,
                assignedVehicleId: assignment.vehicleId,
                currentShipmentId: shipment.id,
                availability: "ON_DUTY",
                verificationStatus: "VERIFIED",
              };
            }
            if (prevAssignment && d.id === prevAssignment.driverId) {
              return {
                ...d,
                assignedVehicleId: null,
                currentShipmentId: null,
                availability: d.active ? "AVAILABLE" : "INACTIVE",
              };
            }
            return d;
          }),
          vehicles: s.vehicles.map((v) =>
            v.id === assignment.vehicleId
              ? {
                  ...v,
                  assignedDriverId: assignment.driverId,
                  currentShipmentId: shipment.id,
                  availability: "IN_USE",
                }
              : v
          ),
          events: [
            {
              id: `evt_transit_${Date.now()}`,
              shipmentId: shipment.id,
              type: isHandover ? "DRIVER_REASSIGNED" : "IN_TRANSIT",
              title: isHandover
                ? "Replacement Driver Verified & Handover Complete"
                : "Pickup Confirmed & In Transit",
              description: isHandover
                ? `New driver verified OTP; previous driver authorization revoked. Tracking continues under ${shipment.trackingId}.`
                : `Driver verified OTP and confirmed parcel pickup. Shipment is now In Transit.`,
              actor: "Driver Verification Portal",
              timestamp: now,
            },
            ...s.events,
          ],
          auditLogs: [
            {
              id: `aud_v_${Date.now()}`,
              timestamp: now,
              actorId: assignment.driverId,
              actorName:
                s.drivers.find((d) => d.id === assignment.driverId)?.fullName ??
                "Driver",
              actorRole: "DRIVER",
              action: isHandover ? "HANDOVER_VERIFIED" : "PICKUP_OTP_VERIFIED",
              entityType: "VERIFICATION",
              entityId: shipment.trackingId,
              summary: isHandover
                ? `Replacement driver verified handover for ${shipment.trackingId}; old token revoked.`
                : `Pickup OTP verified for ${shipment.trackingId}; shipment transitioned to ${nextStatus}.`,
              ipOrOrigin: "driver-mobile-link",
            },
            ...s.auditLogs,
          ],
        }));

        const updated = get().shipments.find((s) => s.id === shipment.id);
        if (updated && !isHandover) {
          get().dispatchCustomerNotification({
            shipment: updated,
            type: "SHIPMENT_DISPATCHED",
            eventKey: `${shipment.id}:DISPATCHED`,
            message: `Your shipment ${updated.trackingId} has been collected from ${updated.pickupLocation.city} and is now In Transit.`,
          });
        }

        get().addToast({
          title: isHandover
            ? `Handover Complete — ${shipment.trackingId}`
            : `${shipment.trackingId} In Transit`,
          description: isHandover
            ? "Previous driver revoked. Continuous tracking active on new driver."
            : "OTP verified and parcel pickup confirmed.",
          variant: "success",
        });

        return {
          ok: true,
          message: isHandover
            ? "Handover verified! Previous driver access revoked. Tracking continues seamlessly."
            : "OTP verified & parcel pickup confirmed! Shipment is now In Transit.",
          shipmentId: shipment.id,
        };
      },

      grantLocationConsent: (token) => {
        const assignment = get().assignments.find((a) => a.trackingToken === token);
        if (!assignment) return { ok: false, message: "Assignment token not found." };
        if (assignment.status === "REVOKED" || assignment.status === "REPLACED") {
          return {
            ok: false,
            message: "Authorization revoked. You can no longer transmit GPS updates.",
          };
        }
        const now = new Date().toISOString();
        set((s) => ({
          assignments: s.assignments.map((a) =>
            a.id === assignment.id ? { ...a, locationConsentGranted: true } : a
          ),
          events: [
            {
              id: `evt_consent_${Date.now()}`,
              shipmentId: assignment.shipmentId,
              type: "LOCATION_CONSENT_GRANTED",
              title: "Driver Location Consent Granted",
              description: "Authorized driver granted browser GPS sharing for active assignment.",
              actor: "Driver Mobile Interface",
              timestamp: now,
            },
            ...s.events,
          ],
        }));
        return { ok: true, message: "Location consent recorded." };
      },

      denyLocationConsent: (token, reason) => {
        const assignment = get().assignments.find((a) => a.trackingToken === token);
        if (!assignment) return;
        const now = new Date().toISOString();
        set((s) => ({
          shipments: s.shipments.map((sh) =>
            sh.id === assignment.shipmentId
              ? { ...sh, status: "TRACKING_UNAVAILABLE", updatedAt: now }
              : sh
          ),
          events: [
            {
              id: `evt_deny_${Date.now()}`,
              shipmentId: assignment.shipmentId,
              type: "LOCATION_PERMISSION_DENIED",
              title: "Location Permission Denied / Unavailable",
              description: reason,
              actor: "Driver Mobile Interface",
              timestamp: now,
            },
            ...s.events,
          ],
        }));
      },

      submitDriverLocation: ({
        token,
        lat,
        lng,
        accuracyMeters,
        speedKmh,
        headingDeg,
        source,
      }) => {
        const state = get();
        const assignment = state.assignments.find((a) => a.trackingToken === token);
        if (!assignment) {
          return { ok: false, message: "Invalid tracking link." };
        }
        if (assignment.status !== "ACTIVE") {
          return {
            ok: false,
            message:
              assignment.status === "REPLACED" || assignment.status === "REVOKED"
                ? "Tracking authorization revoked after driver replacement."
                : "Assignment must be OTP-verified before sending live GPS updates.",
          };
        }

        const shipment = state.shipments.find((s) => s.id === assignment.shipmentId);
        if (!shipment || shipment.status === "DELIVERED" || shipment.status === "CANCELLED") {
          return {
            ok: false,
            message: "Shipment is complete; location collection has stopped.",
          };
        }

        const now = new Date().toISOString();
        const locUpdate: LocationUpdate = {
          id: `loc_${Date.now().toString(36)}`,
          shipmentId: shipment.id,
          assignmentId: assignment.id,
          driverId: assignment.driverId,
          lat,
          lng,
          accuracyMeters,
          speedKmh,
          headingDeg,
          timestamp: now,
          source,
        };

        set((s) => ({
          locationUpdates: [locUpdate, ...s.locationUpdates.slice(0, 149)],
          shipments: s.shipments.map((sh) =>
            sh.id === shipment.id
              ? {
                  ...sh,
                  status:
                    sh.status === "TRACKING_UNAVAILABLE" ? "IN_TRANSIT" : sh.status,
                  currentLocation: {
                    lat,
                    lng,
                    speedKmh: speedKmh ?? 48,
                    headingDeg: headingDeg ?? sh.currentLocation?.headingDeg ?? 90,
                    accuracyMeters,
                    updatedAt: now,
                    source,
                  },
                  updatedAt: now,
                }
              : sh
          ),
          drivers: s.drivers.map((d) =>
            d.id === assignment.driverId
              ? {
                  ...d,
                  lastKnownLocation: { lat, lng },
                  lastLocationUpdate: now,
                }
              : d
          ),
          vehicles: s.vehicles.map((v) =>
            v.id === assignment.vehicleId
              ? {
                  ...v,
                  lastKnownLocation: { lat, lng, label: "Live Telemetry" },
                }
              : v
          ),
        }));

        return { ok: true, message: "GPS coordinate transmitted." };
      },

      tickGpsSimulation: () => {
        const state = get();
        if (!state.simulationRunning) return;
        const now = new Date();
        const nowIso = now.toISOString();
        const stepDelta = 0.014 * state.simulationSpeed;

        let changed = false;
        const updatedShipments = state.shipments.map((sh) => {
          // Preserve live real-device mobile GPS fixes instead of overwriting with simulation
          if (sh.currentLocation?.source === "BROWSER_GEOLOCATION") {
            return sh;
          }
          if (
            sh.status !== "IN_TRANSIT" &&
            sh.status !== "OUT_FOR_DELIVERY"
          ) {
            return sh;
          }
          changed = true;
          const nextProgress = Math.min(0.97, sh.routeProgress + stepDelta);
          const pos = interpolatePoint(
            sh.pickupLocation,
            sh.deliveryLocation,
            nextProgress
          );
          const bearing = computeBearingDeg(
            sh.pickupLocation,
            sh.deliveryLocation
          );
          const nextStatus: ShipmentStatus =
            nextProgress >= 0.85 ? "OUT_FOR_DELIVERY" : sh.status;

          return {
            ...sh,
            status: nextStatus,
            routeProgress: Number(nextProgress.toFixed(4)),
            currentLocation: {
              lat: pos.lat,
              lng: pos.lng,
              speedKmh: nextStatus === "OUT_FOR_DELIVERY" ? 34 : 56,
              headingDeg: bearing,
              accuracyMeters: 11,
              updatedAt: nowIso,
              source: "SIMULATED_GPS" as const,
            },
            updatedAt: nowIso,
          };
        });

        if (!changed) {
          set({ lastTickAt: nowIso });
          return;
        }

        // Sync active driver & vehicle coordinates cleanly
        const activeLocMap = new Map<
          string,
          { lat: number; lng: number; city: string }
        >();
        for (const sh of updatedShipments) {
          if (sh.currentLocation && sh.assignedDriverId) {
            activeLocMap.set(sh.assignedDriverId, {
              lat: sh.currentLocation.lat,
              lng: sh.currentLocation.lng,
              city:
                sh.routeProgress > 0.7
                  ? `Approaching ${sh.deliveryLocation.city}`
                  : `En route ${sh.pickupLocation.city} → ${sh.deliveryLocation.city}`,
            });
          }
        }

        set((s) => ({
          shipments: updatedShipments,
          drivers: s.drivers.map((d) => {
            if (d.lastKnownLocation?.city?.startsWith("Live Mobile GPS")) {
              return d;
            }
            const loc = activeLocMap.get(d.id);
            return loc
              ? {
                  ...d,
                  lastKnownLocation: { lat: loc.lat, lng: loc.lng, city: loc.city },
                  lastLocationUpdate: nowIso,
                }
              : d;
          }),
          vehicles: s.vehicles.map((v) => {
            const loc = v.assignedDriverId
              ? activeLocMap.get(v.assignedDriverId)
              : undefined;
            return loc
              ? {
                  ...v,
                  lastKnownLocation: { lat: loc.lat, lng: loc.lng, label: loc.city },
                }
              : v;
          }),
          lastTickAt: nowIso,
        }));
      },

      simulateShipmentDelay: (shipmentId, reason, delayMinutes = 55) => {
        const state = get();
        const shipment = state.shipments.find((s) => s.id === shipmentId);
        if (!shipment) return;
        const now = new Date();
        const nowIso = now.toISOString();
        const eta = calculateShipmentEta(shipment, now);
        const baseEtaMs = Math.max(
          new Date(shipment.expectedDeliveryAt).getTime(),
          new Date(eta.estimatedArrivalIso).getTime()
        );
        const revisedEtaIso = new Date(
          baseEtaMs + delayMinutes * 60000
        ).toISOString();

        const delayReason =
          reason ||
          `Traffic bottleneck on ${shipment.pickupLocation.city}–${shipment.deliveryLocation.city} highway (+${delayMinutes}m)`;

        const delayEvent: DelayEvent = {
          id: `dly_${Date.now().toString(36)}`,
          shipmentId,
          shipmentTrackingId: shipment.trackingId,
          reason: delayReason,
          ruleTriggered: "MANUAL_SIMULATION",
          severity: delayMinutes >= 60 ? "CRITICAL" : "HIGH",
          delayMinutes,
          revisedEtaAt: revisedEtaIso,
          detectedAt: nowIso,
          resolved: false,
          resolvedAt: null,
          customerNotified: true,
        };

        set((s) => ({
          shipments: s.shipments.map((sh) =>
            sh.id === shipmentId
              ? {
                  ...sh,
                  status: "DELAYED",
                  revisedEtaAt: revisedEtaIso,
                  delayReason,
                  updatedAt: nowIso,
                }
              : sh
          ),
          delayEvents: [delayEvent, ...s.delayEvents],
          events: [
            {
              id: `evt_delay_${Date.now()}`,
              shipmentId,
              type: "DELAY_DETECTED",
              title: "Delivery Delay Detected",
              description: `${delayReason}. Revised ETA: ${new Intl.DateTimeFormat("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              }).format(new Date(revisedEtaIso))}.`,
              actor: "Delay Detection Engine",
              timestamp: nowIso,
            },
            ...s.events,
          ],
        }));

        const updated = get().shipments.find((s) => s.id === shipmentId);
        if (updated) {
          const revisedFormatted = new Intl.DateTimeFormat("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
          }).format(new Date(revisedEtaIso));
          get().dispatchCustomerNotification({
            shipment: updated,
            type: "SHIPMENT_DELAYED",
            eventKey: `${shipmentId}:DELAY_${delayEvent.id}`,
            message: `Your shipment ${updated.trackingId} is experiencing a delay. The revised estimated delivery time is ${revisedFormatted}. We apologize for the inconvenience.`,
          });
        }

        get().addToast({
          title: `Delay Alert: ${shipment.trackingId}`,
          description: "Revised ETA computed and customer delay notification sent.",
          variant: "warning",
        });
      },

      resolveDelayEvent: (delayEventId) => {
        const now = new Date().toISOString();
        const target = get().delayEvents.find((d) => d.id === delayEventId);
        set((s) => ({
          delayEvents: s.delayEvents.map((d) =>
            d.id === delayEventId ? { ...d, resolved: true, resolvedAt: now } : d
          ),
          shipments: target
            ? s.shipments.map((sh) =>
                sh.id === target.shipmentId && sh.status === "DELAYED"
                  ? { ...sh, status: "IN_TRANSIT", delayReason: null, updatedAt: now }
                  : sh
              )
            : s.shipments,
        }));
        get().addToast({
          title: "Delay Alert Resolved",
          description: "Shipment returned to active transit status.",
          variant: "success",
        });
      },

      runDelayScan: () => {
        const state = get();
        let newlyDetected = 0;
        const now = new Date();
        for (const sh of state.shipments) {
          if (sh.status === "DELAYED" || sh.status === "DELIVERED" || sh.status === "CANCELLED") {
            continue;
          }
          const evalRes = evaluateShipmentDelayRules(sh, now);
          if (evalRes.isDelayed && evalRes.ruleTriggered) {
            newlyDetected += 1;
            get().simulateShipmentDelay(
              sh.id,
              evalRes.reason,
              Math.max(20, evalRes.delayMinutes)
            );
          }
        }
        get().addToast({
          title: "Rule-Based Delay Scan Complete",
          description:
            newlyDetected > 0
              ? `${newlyDetected} shipment(s) flagged with SLA delay alerts.`
              : "All active shipments are currently within SLA corridors.",
          variant: newlyDetected > 0 ? "warning" : "success",
        });
        return newlyDetected;
      },

      dispatchCustomerNotification: ({ shipment, type, eventKey, message }) => {
        const existing = get().notifications.some(
          (n) => n.eventKey === eventKey
        );
        if (existing) return; // Prevent duplicate notifications for the same event

        const notification: Notification = {
          id: `ntf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          shipmentId: shipment.id,
          shipmentTrackingId: shipment.trackingId,
          eventKey,
          recipientName: shipment.customer.name,
          recipientMaskedContact: maskMobile(shipment.customer.mobile),
          type,
          channel: "SMS",
          message,
          status: "DELIVERED",
          timestamp: new Date().toISOString(),
          isSimulation: get().integrationMode === "simulation",
        };

        set((s) => ({
          notifications: [notification, ...s.notifications],
        }));
      },
    }),
    {
      name: "logicore-state-v3",
      storage: createJSONStorage(() => getSafeStorage()),
      partialize: (state) => ({
        organization: state.organization,
        warehouses: state.warehouses,
        drivers: state.drivers,
        vehicles: state.vehicles,
        shipments: state.shipments,
        assignments: state.assignments,
        challenges: state.challenges,
        voiceCalls: state.voiceCalls,
        locationUpdates: state.locationUpdates,
        events: state.events,
        notifications: state.notifications,
        delayEvents: state.delayEvents,
        auditLogs: state.auditLogs,
        session: state.session,
        integrationMode: state.integrationMode,
        mapProvider: state.mapProvider,
        simulationSpeed: state.simulationSpeed,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        if (state.organization?.name?.toLowerCase().includes("sarbajira")) {
          state.organization = {
            ...state.organization,
            id: "org_logicore_01",
            name: "LogiCore — Logistics Operations",
            slug: "logicore-logistics",
          };
        }
        if (state.session?.email?.toLowerCase().includes("sarbajira")) {
          state.session = {
            ...state.session,
            email: state.session.email.replace(/sarbajira/gi, "logicore"),
          };
        }
      },
    }
  )
);
