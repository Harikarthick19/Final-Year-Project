import type {
  DriverLanguage,
  ShipmentStatus,
  VehicleType,
} from "@/types/logistics";

export const SUPPORTED_LANGUAGES: Array<{
  code: DriverLanguage;
  label: string;
  nativeLabel: string;
  voiceLocale: string;
}> = [
  { code: "English", label: "English", nativeLabel: "English", voiceLocale: "en-IN" },
  { code: "Tamil", label: "Tamil", nativeLabel: "தமிழ்", voiceLocale: "ta-IN" },
  { code: "Hindi", label: "Hindi", nativeLabel: "हिन्दी", voiceLocale: "hi-IN" },
  { code: "Telugu", label: "Telugu", nativeLabel: "తెలుగు", voiceLocale: "te-IN" },
  { code: "Malayalam", label: "Malayalam", nativeLabel: "മലയാളം", voiceLocale: "ml-IN" },
  { code: "Kannada", label: "Kannada", nativeLabel: "ಕನ್ನಡ", voiceLocale: "kn-IN" },
];

export const VEHICLE_TYPES: VehicleType[] = [
  "Delivery Van",
  "Mini Truck",
  "Light Commercial Vehicle",
  "Heavy Truck",
  "Container Truck",
  "Two-Wheeler",
];

export const SHIPMENT_LIFECYCLE_ORDER: ShipmentStatus[] = [
  "CREATED",
  "AWAITING_ASSIGNMENT",
  "DRIVER_ASSIGNED",
  "OTP_VERIFICATION_PENDING",
  "PICKUP_CONFIRMED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export const EXCEPTION_STATUSES: ShipmentStatus[] = [
  "DELAYED",
  "VERIFICATION_FAILED",
  "DRIVER_REPLACEMENT_PENDING",
  "TRACKING_UNAVAILABLE",
  "DELIVERY_FAILED",
  "CANCELLED",
];

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  CREATED: "Created",
  AWAITING_ASSIGNMENT: "Awaiting Driver",
  DRIVER_ASSIGNED: "Driver Assigned",
  OTP_VERIFICATION_PENDING: "Awaiting Verification",
  PICKUP_CONFIRMED: "Collected",
  IN_TRANSIT: "In Transit",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  DELAYED: "Delayed",
  VERIFICATION_FAILED: "Verification Failed",
  DRIVER_REPLACEMENT_PENDING: "Driver Change Pending",
  TRACKING_UNAVAILABLE: "Location Unavailable",
  DELIVERY_FAILED: "Delivery Failed",
  CANCELLED: "Cancelled",
};

/**
 * Controlled lifecycle transition map.
 * Preserves workflow integrity while allowing controlled exception transitions.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  CREATED: ["AWAITING_ASSIGNMENT", "DRIVER_ASSIGNED", "CANCELLED"],
  AWAITING_ASSIGNMENT: ["DRIVER_ASSIGNED", "CANCELLED"],
  DRIVER_ASSIGNED: [
    "OTP_VERIFICATION_PENDING",
    "DRIVER_REPLACEMENT_PENDING",
    "CANCELLED",
  ],
  OTP_VERIFICATION_PENDING: [
    "PICKUP_CONFIRMED",
    "VERIFICATION_FAILED",
    "DRIVER_REPLACEMENT_PENDING",
    "CANCELLED",
  ],
  VERIFICATION_FAILED: [
    "OTP_VERIFICATION_PENDING",
    "DRIVER_REPLACEMENT_PENDING",
    "CANCELLED",
  ],
  PICKUP_CONFIRMED: [
    "IN_TRANSIT",
    "DELAYED",
    "DRIVER_REPLACEMENT_PENDING",
    "CANCELLED",
  ],
  IN_TRANSIT: [
    "OUT_FOR_DELIVERY",
    "DELAYED",
    "DRIVER_REPLACEMENT_PENDING",
    "TRACKING_UNAVAILABLE",
    "DELIVERED",
  ],
  OUT_FOR_DELIVERY: [
    "DELIVERED",
    "DELAYED",
    "DELIVERY_FAILED",
    "DRIVER_REPLACEMENT_PENDING",
  ],
  DELAYED: [
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "DRIVER_REPLACEMENT_PENDING",
    "DELIVERY_FAILED",
  ],
  DRIVER_REPLACEMENT_PENDING: [
    "OTP_VERIFICATION_PENDING",
    "PICKUP_CONFIRMED",
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELAYED",
  ],
  TRACKING_UNAVAILABLE: [
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELAYED",
    "DRIVER_REPLACEMENT_PENDING",
  ],
  DELIVERY_FAILED: ["OUT_FOR_DELIVERY", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const DELAY_DETECTION_CONFIG = {
  stationaryThresholdMinutes: 20,
  staleLocationThresholdMinutes: 15,
  routeDeviationThresholdKm: 12,
  dispatchDelayThresholdMinutes: 30,
};

export const TAMIL_NADU_HUBS = [
  { name: "Chennai Ambattur Logistics Hub", city: "Chennai", lat: 13.1143, lng: 80.1548 },
  { name: "Coimbatore Peelamedu Freight Depot", city: "Coimbatore", lat: 11.0283, lng: 77.0266 },
  { name: "Tiruchirappalli Central Distribution", city: "Tiruchirappalli", lat: 10.7905, lng: 78.7047 },
  { name: "Madurai Kappalur Industrial Park", city: "Madurai", lat: 9.8396, lng: 78.0273 },
  { name: "Salem Omalur Regional Terminal", city: "Salem", lat: 11.7418, lng: 78.0448 },
  { name: "Hosur SIPCOT Dispatch Point", city: "Hosur", lat: 12.7409, lng: 77.8253 },
] as const;

export const OTP_POLICY = {
  ttlSeconds: 300,
  maxAttempts: 5,
  resendCooldownSeconds: 30,
} as const;
