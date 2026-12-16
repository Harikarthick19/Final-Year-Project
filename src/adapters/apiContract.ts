import type {
  AuditLog,
  Driver,
  DriverLanguage,
  LocationUpdate,
  Notification,
  ParcelCategory,
  Shipment,
  ShipmentPriority,
  Vehicle,
  Warehouse,
} from "@/types/logistics";

/**
 * Proposed backend API contracts for FastAPI + PostgreSQL/PostGIS + Redis.
 * Configurable adapter boundary ensures switching from Simulation Mode to Live API
 * requires zero frontend page redesign.
 */
export interface CreateShipmentRequest {
  orderId: string;
  customerName: string;
  customerMobile: string;
  customerEmail?: string;
  warehouseId: string;
  pickupAddress: string;
  pickupCity: string;
  pickupState?: string;
  pickupLat: number;
  pickupLng: number;
  deliveryAddress: string;
  deliveryCity: string;
  deliveryState?: string;
  deliveryLat: number;
  deliveryLng: number;
  parcelCategory: ParcelCategory;
  parcelQuantity: number;
  parcelWeightKg: number;
  priority: ShipmentPriority;
  scheduledDispatchAt: string;
  expectedDeliveryAt: string;
  assignedDriverId?: string | null;
  assignedVehicleId?: string | null;
  specialInstructions: string;
}

export interface AssignDriverRequest {
  driverId: string;
  vehicleId: string;
  language?: DriverLanguage;
}

export interface ReassignDriverRequest {
  newDriverId: string;
  reason: string;
  vehicleId?: string; // Optional; vehicle stays unchanged by default
  language?: DriverLanguage;
}

export interface VerificationRequestPayload {
  shipmentId: string;
  assignmentId: string;
  language?: DriverLanguage;
}

export interface VerificationConfirmPayload {
  token: string;
  otp: string;
  confirmPickup: boolean;
}

export interface LocationPushPayload {
  token: string;
  shipmentId: string;
  assignmentId: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKmh: number | null;
  headingDeg: number | null;
  source: "BROWSER_GEOLOCATION" | "SIMULATED_GPS" | "VEHICLE_HARDWARE";
}

export interface PublicTrackingResponse {
  trackingId: string;
  orderIdMasked: string;
  status: Shipment["status"];
  originCity: string;
  destinationCity: string;
  originCoords: { lat: number; lng: number };
  destinationCoords: { lat: number; lng: number };
  approximateLocation: { lat: number; lng: number; label: string } | null;
  routeProgress: number;
  expectedDeliveryAt: string;
  revisedEtaAt: string | null;
  lastUpdatedAt: string;
  delayInfo: string | null;
  timeline: Array<{
    stage: string;
    label: string;
    state: "completed" | "current" | "upcoming";
    timestamp?: string;
  }>;
}

export interface LogisticsApiAdapter {
  readonly mode: "simulation" | "api";
  listShipments(): Promise<Shipment[]>;
  getShipment(id: string): Promise<Shipment | null>;
  createShipment(payload: CreateShipmentRequest): Promise<Shipment>;
  assignDriver(shipmentId: string, payload: AssignDriverRequest): Promise<void>;
  reassignDriver(shipmentId: string, payload: ReassignDriverRequest): Promise<void>;
  requestVerification(payload: VerificationRequestPayload): Promise<void>;
  confirmVerification(payload: VerificationConfirmPayload): Promise<{
    verified: boolean;
    message: string;
  }>;
  resendVerification(challengeId: string): Promise<void>;
  pushLocation(payload: LocationPushPayload): Promise<LocationUpdate>;
  getPublicTracking(trackingId: string): Promise<PublicTrackingResponse | null>;
  listDrivers(): Promise<Driver[]>;
  listVehicles(): Promise<Vehicle[]>;
  listWarehouses(): Promise<Warehouse[]>;
  listNotifications(): Promise<Notification[]>;
  listAuditLogs(): Promise<AuditLog[]>;
}

export const API_ENDPOINTS = {
  shipments: "/api/shipments",
  shipmentById: (id: string) => `/api/shipments/${id}`,
  assignShipment: (id: string) => `/api/shipments/${id}/assign`,
  reassignShipment: (id: string) => `/api/shipments/${id}/reassign`,
  verificationRequest: "/api/verification/request",
  verificationConfirm: "/api/verification/confirm",
  verificationResend: "/api/verification/resend",
  trackingLocation: "/api/tracking/location",
  publicTracking: (trackingId: string) => `/api/tracking/${trackingId}`,
  drivers: "/api/drivers",
  vehicles: "/api/vehicles",
  warehouses: "/api/warehouses",
  notifications: "/api/notifications",
  analytics: "/api/analytics",
  auditLogs: "/api/audit-logs",
  voiceWebhook: "/api/webhooks/voice",
  smsWebhook: "/api/webhooks/sms",
} as const;
