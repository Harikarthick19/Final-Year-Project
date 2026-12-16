export type UserRole = "ADMIN" | "OPERATIONS_MANAGER" | "DISPATCHER" | "AUDITOR";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  region: string;
  timezone: string;
  active: boolean;
}

export interface GeoPoint {
  lat: number;
  lng: number;
  address: string;
  city: string;
  state: string;
  postalCode?: string;
}

export interface Warehouse {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  contactName: string;
  contactPhone: string;
  operatingHours: string;
  active: boolean;
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  companyName?: string;
}

export type DriverLanguage =
  | "Tamil"
  | "English"
  | "Hindi"
  | "Telugu"
  | "Malayalam"
  | "Kannada";

export type DriverAvailability =
  | "AVAILABLE"
  | "ON_DUTY"
  | "VERIFICATION_PENDING"
  | "OFF_DUTY"
  | "INACTIVE";

export type DriverVerificationStatus =
  | "VERIFIED"
  | "PENDING"
  | "FAILED"
  | "NOT_STARTED";

export interface Driver {
  id: string;
  organizationId: string;
  fullName: string;
  mobile: string;
  preferredLanguage: DriverLanguage;
  licenceNumber: string;
  licenceExpiry: string;
  assignedVehicleId: string | null;
  currentShipmentId: string | null;
  availability: DriverAvailability;
  verificationStatus: DriverVerificationStatus;
  active: boolean;
  lastKnownLocation: {
    lat: number;
    lng: number;
    city?: string;
  } | null;
  lastLocationUpdate: string | null;
  completedShipments: number;
  onTimeRate: number;
}

export type VehicleType =
  | "Delivery Van"
  | "Mini Truck"
  | "Light Commercial Vehicle"
  | "Heavy Truck"
  | "Container Truck"
  | "Two-Wheeler";

export type VehicleAvailability =
  | "AVAILABLE"
  | "IN_USE"
  | "MAINTENANCE"
  | "RETIRED";

export type MaintenanceStatus =
  | "OPERATIONAL"
  | "SCHEDULED_SERVICE"
  | "UNDER_MAINTENANCE";

export interface Vehicle {
  id: string;
  organizationId: string;
  registrationNumber: string;
  vehicleType: VehicleType;
  capacityKg: number;
  assignedDriverId: string | null;
  currentShipmentId: string | null;
  availability: VehicleAvailability;
  lastKnownLocation: {
    lat: number;
    lng: number;
    label?: string;
  } | null;
  maintenanceStatus: MaintenanceStatus;
  insuranceExpiry: string;
  registrationDocStatus: "VALID" | "EXPIRING_SOON" | "EXPIRED";
}

export type ShipmentStatus =
  | "CREATED"
  | "AWAITING_ASSIGNMENT"
  | "DRIVER_ASSIGNED"
  | "OTP_VERIFICATION_PENDING"
  | "PICKUP_CONFIRMED"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "DELAYED"
  | "VERIFICATION_FAILED"
  | "DRIVER_REPLACEMENT_PENDING"
  | "TRACKING_UNAVAILABLE"
  | "DELIVERY_FAILED"
  | "CANCELLED";

export type ShipmentPriority = "STANDARD" | "EXPRESS" | "CRITICAL";

export type ParcelCategory =
  | "Electronics"
  | "Industrial Machinery"
  | "Pharmaceuticals"
  | "Automotive Parts"
  | "Retail Consumer Goods"
  | "Cold Chain Freight";

export interface Shipment {
  id: string;
  organizationId: string;
  orderId: string;
  trackingId: string;
  customer: Customer;
  warehouseId: string;
  pickupLocation: GeoPoint;
  deliveryLocation: GeoPoint;
  parcelCategory: ParcelCategory;
  parcelQuantity: number;
  parcelWeightKg: number;
  priority: ShipmentPriority;
  status: ShipmentStatus;
  scheduledDispatchAt: string;
  expectedDeliveryAt: string;
  revisedEtaAt: string | null;
  deliveredAt: string | null;
  assignedDriverId: string | null;
  assignedVehicleId: string | null;
  activeAssignmentId: string | null;
  specialInstructions: string;
  routeProgress: number; // 0 to 1
  routeWaypoints: Array<{ lat: number; lng: number }>;
  currentLocation: {
    lat: number;
    lng: number;
    speedKmh: number;
    headingDeg: number;
    accuracyMeters: number;
    updatedAt: string;
    source: "SIMULATED_GPS" | "BROWSER_GEOLOCATION" | "VEHICLE_HARDWARE";
  } | null;
  delayReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AssignmentStatus =
  | "PENDING_VERIFICATION"
  | "ACTIVE"
  | "PENDING_HANDOVER"
  | "REPLACED"
  | "COMPLETED"
  | "REVOKED";

export interface DriverAssignment {
  id: string;
  shipmentId: string;
  driverId: string;
  vehicleId: string;
  status: AssignmentStatus;
  trackingToken: string;
  trackingTokenExpiresAt: string;
  locationConsentGranted: boolean;
  replacesAssignmentId: string | null;
  reassignmentReason: string | null;
  assignedAt: string;
  activatedAt: string | null;
  endedAt: string | null;
  assignedBy: string;
}

export type VerificationStatus =
  | "PENDING"
  | "VERIFIED"
  | "FAILED"
  | "EXPIRED"
  | "LOCKED";

export interface VerificationChallenge {
  id: string;
  shipmentId: string;
  assignmentId: string;
  driverId: string;
  language: DriverLanguage;
  /**
   * Security note: Production stores only salted hash server-side.
   * demoHintOtp is populated exclusively when integrationMode === "simulation"
   * so QA evaluators can test OTP verification without paid SMS/Voice gateways.
   */
  otpHash: string;
  demoHintOtp?: string;
  status: VerificationStatus;
  attempts: number;
  maxAttempts: number;
  resendCount: number;
  lastSentAt: string;
  expiresAt: string;
  verifiedAt: string | null;
  pickupConfirmed: boolean;
  isSimulation: boolean;
}

export type VoiceCallStatus =
  | "QUEUED"
  | "CALLING"
  | "ANSWERED"
  | "NO_ANSWER"
  | "BUSY"
  | "FAILED"
  | "COMPLETED";

export interface VoiceCall {
  id: string;
  shipmentId: string;
  challengeId: string;
  driverId: string;
  driverName: string;
  maskedMobile: string;
  language: DriverLanguage;
  provider: "EXOTEL_SIM" | "TWILIO_SIM" | "EXOTEL" | "TWILIO";
  callStatus: VoiceCallStatus;
  durationSeconds: number;
  retryCount: number;
  smsDeliveryStatus: "QUEUED" | "DELIVERED" | "FAILED";
  transcriptPreview: string;
  initiatedAt: string;
  completedAt: string | null;
  isSimulation: boolean;
}

export interface LocationUpdate {
  id: string;
  shipmentId: string;
  assignmentId: string;
  driverId: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKmh: number | null;
  headingDeg: number | null;
  timestamp: string;
  source: "SIMULATED_GPS" | "BROWSER_GEOLOCATION" | "VEHICLE_HARDWARE";
}

export interface ShipmentEvent {
  id: string;
  shipmentId: string;
  type:
    | "SHIPMENT_CREATED"
    | "DRIVER_ASSIGNED"
    | "VERIFICATION_REQUESTED"
    | "VOICE_CALL_LOGGED"
    | "OTP_VERIFIED"
    | "OTP_FAILED"
    | "PICKUP_CONFIRMED"
    | "IN_TRANSIT"
    | "OUT_FOR_DELIVERY"
    | "DELAY_DETECTED"
    | "DRIVER_REASSIGNED"
    | "LOCATION_CONSENT_GRANTED"
    | "LOCATION_PERMISSION_DENIED"
    | "DELIVERED"
    | "DELIVERY_FAILED"
    | "CANCELLED";
  title: string;
  description: string;
  actor: string;
  timestamp: string;
  metadata?: Record<string, string | number | boolean>;
}

export type NotificationType =
  | "SHIPMENT_CREATED"
  | "SHIPMENT_COLLECTED"
  | "SHIPMENT_DISPATCHED"
  | "SHIPMENT_DELAYED"
  | "REVISED_ETA"
  | "OUT_FOR_DELIVERY"
  | "SHIPMENT_DELIVERED"
  | "DELIVERY_UNSUCCESSFUL";

export interface Notification {
  id: string;
  shipmentId: string;
  shipmentTrackingId: string;
  eventKey: string; // Prevents duplicate notifications for the same event
  recipientName: string;
  recipientMaskedContact: string;
  type: NotificationType;
  channel: "SMS" | "EMAIL" | "WHATSAPP_SIM";
  message: string;
  status: "QUEUED" | "SENT" | "DELIVERED" | "FAILED";
  failureReason?: string;
  timestamp: string;
  isSimulation: boolean;
}

export type DelaySeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface DelayEvent {
  id: string;
  shipmentId: string;
  shipmentTrackingId: string;
  reason: string;
  ruleTriggered:
    | "ETA_EXCEEDS_COMMITMENT"
    | "STATIONARY_THRESHOLD"
    | "STALE_GPS_SIGNAL"
    | "DISPATCH_DELAYED"
    | "ROUTE_DEVIATION"
    | "MANUAL_SIMULATION";
  severity: DelaySeverity;
  delayMinutes: number;
  revisedEtaAt: string;
  detectedAt: string;
  resolved: boolean;
  resolvedAt: string | null;
  customerNotified: boolean;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | "DRIVER" | "SYSTEM";
  action: string;
  entityType:
    | "SHIPMENT"
    | "DRIVER"
    | "VEHICLE"
    | "WAREHOUSE"
    | "VERIFICATION"
    | "ASSIGNMENT"
    | "NOTIFICATION"
    | "AUTH"
    | "SETTINGS";
  entityId: string;
  summary: string;
  ipOrOrigin: string;
}

export type MapProvider = "osm" | "google" | "apple";

export interface AuthSession {
  authenticated: boolean;
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId: string;
  mfaVerified: boolean;
  loggedInAt: string;
}
