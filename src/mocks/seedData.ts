import {
  computeBearingDeg,
  hashOtpForDemo,
  interpolatePoint,
  maskMobile,
} from "@/lib/utils";
import { buildDriverSmsMessage, buildVoiceVerificationScript } from "@/services/voiceTemplates";
import type {
  AuditLog,
  DelayEvent,
  Driver,
  DriverAssignment,
  DriverLanguage,
  LocationUpdate,
  Notification,
  Organization,
  ParcelCategory,
  Shipment,
  ShipmentEvent,
  ShipmentPriority,
  ShipmentStatus,
  Vehicle,
  VehicleType,
  VerificationChallenge,
  VoiceCall,
  Warehouse,
} from "@/types/logistics";

export interface SeedDataset {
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
}

const DESTINATIONS = [
  { city: "Chennai", address: "Plot 14, Guindy Industrial Estate, Chennai", lat: 13.0067, lng: 80.2206, postal: "600032" },
  { city: "Coimbatore", address: "88 Avinashi Road, Peelamedu, Coimbatore", lat: 11.0246, lng: 77.0079, postal: "641004" },
  { city: "Hosur", address: "SIPCOT Phase II, Hosur", lat: 12.7195, lng: 77.8124, postal: "635109" },
  { city: "Madurai", address: "19 Mattuthavani Ring Road, Madurai", lat: 9.9384, lng: 78.1558, postal: "625020" },
  { city: "Salem", address: "42 Five Roads Junction, Salem", lat: 11.6744, lng: 78.1378, postal: "636004" },
  { city: "Tiruchirappalli", address: "74 Thillai Nagar Main Rd, Tiruchirappalli", lat: 10.8241, lng: 78.6852, postal: "620018" },
  { city: "Vellore", address: "12 Katpadi Bypass Rd, Vellore", lat: 12.9698, lng: 79.1559, postal: "632006" },
  { city: "Erode", address: "55 Perundurai Road, Erode", lat: 11.3358, lng: 77.7052, postal: "638011" },
  { city: "Tiruppur", address: "29 Avinashi Apparel Park, Tiruppur", lat: 11.1243, lng: 77.3411, postal: "641603" },
  { city: "Thanjavur", address: "16 Medical College Road, Thanjavur", lat: 10.7662, lng: 79.1157, postal: "613004" },
];

const DRIVER_PROFILES: Array<{
  name: string;
  lang: DriverLanguage;
  city: string;
  lat: number;
  lng: number;
}> = [
  { name: "Karthikeyan Subramanian", lang: "Tamil", city: "Chennai", lat: 13.0827, lng: 80.2707 },
  { name: "Senthil Kumar Natarajan", lang: "Tamil", city: "Coimbatore", lat: 11.0168, lng: 76.9558 },
  { name: "Aravind Rajasekaran", lang: "English", city: "Hosur", lat: 12.7409, lng: 77.8253 },
  { name: "Muruganandam Perumal", lang: "Tamil", city: "Madurai", lat: 9.9252, lng: 78.1198 },
  { name: "Prakash Venkatachalam", lang: "Telugu", city: "Salem", lat: 11.6643, lng: 78.146 },
  { name: "Deepak Krishnan", lang: "Malayalam", city: "Coimbatore", lat: 11.041, lng: 77.018 },
  { name: "Raghavendra Rao", lang: "Kannada", city: "Hosur", lat: 12.735, lng: 77.842 },
  { name: "Vigneshwaran Selvam", lang: "Tamil", city: "Tiruchirappalli", lat: 10.7905, lng: 78.7047 },
  { name: "Imran Basha", lang: "Hindi", city: "Chennai", lat: 13.112, lng: 80.165 },
  { name: "Balasubramanian S", lang: "Tamil", city: "Madurai", lat: 9.882, lng: 78.081 },
  { name: "Suresh Babu", lang: "Telugu", city: "Chennai", lat: 13.045, lng: 80.194 },
  { name: "Manikandan Durai", lang: "Tamil", city: "Salem", lat: 11.71, lng: 78.08 },
  { name: "Nagaraj Gowda", lang: "Kannada", city: "Hosur", lat: 12.752, lng: 77.81 },
  { name: "Harish Nair", lang: "Malayalam", city: "Tiruppur", lat: 11.11, lng: 77.34 },
  { name: "Rajesh Sharma", lang: "Hindi", city: "Chennai", lat: 13.095, lng: 80.21 },
  { name: "Saravanan Muthu", lang: "Tamil", city: "Erode", lat: 11.341, lng: 77.717 },
  { name: "Dinesh Karthik R", lang: "English", city: "Tiruchirappalli", lat: 10.805, lng: 78.69 },
  { name: "Palaniappan K", lang: "Tamil", city: "Madurai", lat: 9.91, lng: 78.12 },
  { name: "Gopi Krishna", lang: "Telugu", city: "Vellore", lat: 12.9165, lng: 79.1325 },
  { name: "Anandavelu P", lang: "Tamil", city: "Coimbatore", lat: 11.03, lng: 77.04 },
];

const CUSTOMER_COMPANIES = [
  "Kaveri Precision Components",
  "Nilgiri MedTech Supplies",
  "Coromandel Auto Ancillaries",
  "Pallava Industrial Systems",
  "Chettinad Cold Chain",
  "Kongu Textile Exports",
  "Marina Retail Distributors",
  "Vaigai Agro Engineering",
  "Pothigai Electronics",
  "Deccan Hardware Mart",
];

const PARCEL_CATEGORIES: ParcelCategory[] = [
  "Electronics",
  "Industrial Machinery",
  "Pharmaceuticals",
  "Automotive Parts",
  "Retail Consumer Goods",
  "Cold Chain Freight",
];

const VEHICLE_SPECS: Array<{ type: VehicleType; cap: number }> = [
  { type: "Container Truck", cap: 12000 },
  { type: "Heavy Truck", cap: 8500 },
  { type: "Light Commercial Vehicle", cap: 3500 },
  { type: "Mini Truck", cap: 1800 },
  { type: "Delivery Van", cap: 1200 },
  { type: "Two-Wheeler", cap: 45 },
];

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function hoursFromNowIso(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

function buildRouteWaypoints(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): Array<{ lat: number; lng: number }> {
  const mid1 = interpolatePoint(from, to, 0.28);
  const mid2 = interpolatePoint(from, to, 0.56);
  const mid3 = interpolatePoint(from, to, 0.82);
  // Subtle realistic highway curve offset
  return [
    { lat: from.lat, lng: from.lng },
    { lat: Number((mid1.lat + 0.045).toFixed(5)), lng: Number((mid1.lng - 0.032).toFixed(5)) },
    { lat: Number((mid2.lat + 0.028).toFixed(5)), lng: Number((mid2.lng + 0.041).toFixed(5)) },
    { lat: Number((mid3.lat - 0.022).toFixed(5)), lng: Number((mid3.lng + 0.018).toFixed(5)) },
    { lat: to.lat, lng: to.lng },
  ];
}

export function createSeedDataset(): SeedDataset {
  const organization: Organization = {
    id: "org_sarbajira_01",
    name: "Sarbajira Software Systems — Logistics Division",
    slug: "sarbajira-logistics",
    region: "Tamil Nadu, India",
    timezone: "Asia/Kolkata",
    active: true,
  };

  // 3 Warehouses
  const warehouses: Warehouse[] = [
    {
      id: "WH-CHN-01",
      organizationId: organization.id,
      code: "CHN-AMB",
      name: "Chennai Ambattur Central Hub",
      address: "Plot 42, Ambattur Industrial Estate, Chennai, Tamil Nadu",
      city: "Chennai",
      state: "Tamil Nadu",
      lat: 13.1143,
      lng: 80.1548,
      contactName: "Sundararajan V",
      contactPhone: "+91 44 4201 1101",
      operatingHours: "24x7 Automated Dispatch",
      active: true,
    },
    {
      id: "WH-CBE-02",
      organizationId: organization.id,
      code: "CBE-PLD",
      name: "Coimbatore Peelamedu Freight Depot",
      address: "118 Codissia Road, Peelamedu, Coimbatore, Tamil Nadu",
      city: "Coimbatore",
      state: "Tamil Nadu",
      lat: 11.0283,
      lng: 77.0266,
      contactName: "Meenakshi Sundaram",
      contactPhone: "+91 422 257 4402",
      operatingHours: "05:00 - 23:00 IST",
      active: true,
    },
    {
      id: "WH-MDU-03",
      organizationId: organization.id,
      code: "MDU-KPL",
      name: "Madurai Kappalur Industrial Park",
      address: "Sector B-7, SIDCO Kappalur, Madurai, Tamil Nadu",
      city: "Madurai",
      state: "Tamil Nadu",
      lat: 9.8396,
      lng: 78.0273,
      contactName: "Thirumalai N",
      contactPhone: "+91 452 248 9003",
      operatingHours: "06:00 - 22:30 IST",
      active: true,
    },
  ];

  // 15 Vehicles
  const vehicles: Vehicle[] = Array.from({ length: 15 }, (_, idx) => {
    const spec = VEHICLE_SPECS[idx % VEHICLE_SPECS.length]!;
    const regNum = `TN ${String((idx % 3 === 0 ? 1 : idx % 3 === 1 ? 37 : 59)).padStart(2, "0")} BH ${String(4100 + idx * 37)}`;
    const wh = warehouses[idx % warehouses.length]!;
    const isMaintenance = idx === 14;
    return {
      id: `VEH-${String(idx + 1).padStart(3, "0")}`,
      organizationId: organization.id,
      registrationNumber: regNum,
      vehicleType: spec.type,
      capacityKg: spec.cap,
      assignedDriverId: null,
      currentShipmentId: null,
      availability: isMaintenance ? "MAINTENANCE" : "AVAILABLE",
      lastKnownLocation: {
        lat: wh.lat,
        lng: wh.lng,
        label: wh.city,
      },
      maintenanceStatus: isMaintenance ? "UNDER_MAINTENANCE" : "OPERATIONAL",
      insuranceExpiry: "2027-08-15",
      registrationDocStatus: idx === 13 ? "EXPIRING_SOON" : "VALID",
    };
  });

  // 20 Drivers
  const drivers: Driver[] = DRIVER_PROFILES.map((profile, idx) => {
    const isInactive = idx === 19;
    return {
      id: `DRV-${String(idx + 1).padStart(3, "0")}`,
      organizationId: organization.id,
      fullName: profile.name,
      mobile: `+91 9840${String(100000 + idx * 4321).slice(0, 6)}`,
      preferredLanguage: profile.lang,
      licenceNumber: `TN-${String(10 + idx).padStart(2, "0")}-202100${1200 + idx}`,
      licenceExpiry: "2029-11-30",
      assignedVehicleId: null,
      currentShipmentId: null,
      availability: isInactive ? "INACTIVE" : "AVAILABLE",
      verificationStatus: "NOT_STARTED",
      active: !isInactive,
      lastKnownLocation: {
        lat: profile.lat,
        lng: profile.lng,
        city: profile.city,
      },
      lastLocationUpdate: hoursAgoIso(0.3 + (idx % 5) * 0.2),
      completedShipments: 28 + ((idx * 7) % 65),
      onTimeRate: Number((91.5 + ((idx * 1.3) % 7.5)).toFixed(1)),
    };
  });

  // 50 Shipments across realistic lifecycle stages
  // Put OTP_VERIFICATION_PENDING, DRIVER_REPLACEMENT_PENDING, and DELAYED first
  // so all active driver-assigned workflows have live challenges and verification calls!
  const statusSchedule: ShipmentStatus[] = [
    // 4 OTP_VERIFICATION_PENDING (Tamil, English, Hindi, Telugu drivers)
    ...Array(4).fill("OTP_VERIFICATION_PENDING"),
    // 4 IN_TRANSIT (active moving vehicles)
    ...Array(4).fill("IN_TRANSIT"),
    // 2 OUT_FOR_DELIVERY
    ...Array(2).fill("OUT_FOR_DELIVERY"),
    // 2 DELAYED
    ...Array(2).fill("DELAYED"),
    // 1 DRIVER_REPLACEMENT_PENDING
    "DRIVER_REPLACEMENT_PENDING",
    // 1 VERIFICATION_FAILED
    "VERIFICATION_FAILED",
    // 2 PICKUP_CONFIRMED
    ...Array(2).fill("PICKUP_CONFIRMED"),
    // 2 DRIVER_ASSIGNED
    ...Array(2).fill("DRIVER_ASSIGNED"),
    // 3 AWAITING_ASSIGNMENT
    ...Array(3).fill("AWAITING_ASSIGNMENT"),
    // 2 CREATED
    ...Array(2).fill("CREATED"),
    // 1 TRACKING_UNAVAILABLE
    "TRACKING_UNAVAILABLE",
    // 6 more IN_TRANSIT
    ...Array(6).fill("IN_TRANSIT"),
    // 2 more OUT_FOR_DELIVERY
    ...Array(2).fill("OUT_FOR_DELIVERY"),
    // 2 more DELAYED
    ...Array(2).fill("DELAYED"),
    // 13 DELIVERED
    ...Array(13).fill("DELIVERED"),
    // 1 CANCELLED
    "CANCELLED",
  ] as ShipmentStatus[];

  const shipments: Shipment[] = [];
  const assignments: DriverAssignment[] = [];
  const challenges: VerificationChallenge[] = [];
  const voiceCalls: VoiceCall[] = [];
  const locationUpdates: LocationUpdate[] = [];
  const events: ShipmentEvent[] = [];
  const notifications: Notification[] = [];
  const delayEvents: DelayEvent[] = [];
  const auditLogs: AuditLog[] = [];

  let activePairIdx = 0;

  for (let i = 0; i < 50; i++) {
    const status = statusSchedule[i] ?? "DELIVERED";
    const wh = warehouses[i % warehouses.length]!;
    // Pick destination different from warehouse city where possible
    const destPool = DESTINATIONS.filter((d) => d.city !== wh.city);
    const dest = destPool[i % destPool.length]!;
    const trackingId = `SHP-2026-${String(1001 + i)}`;
    const orderId = `ORD-TN-${String(84001 + i)}`;
    const shipmentId = `shp_${String(i + 1).padStart(3, "0")}`;
    const priority: ShipmentPriority =
      i % 7 === 0 ? "CRITICAL" : i % 3 === 0 ? "EXPRESS" : "STANDARD";
    const category = PARCEL_CATEGORIES[i % PARCEL_CATEGORIES.length]!;

    const createdHoursAgo = status === "DELIVERED" ? 24 + (i % 6) * 24 : 2 + (i % 8);
    const createdAt = hoursAgoIso(createdHoursAgo);
    const scheduledDispatchAt = hoursAgoIso(Math.max(0.5, createdHoursAgo - 1));
    const expectedDeliveryAt =
      status === "DELIVERED"
        ? hoursAgoIso(Math.max(1, createdHoursAgo - 6))
        : status === "DELAYED"
        ? hoursAgoIso(0.6)
        : hoursFromNowIso(2 + (i % 6));

    const needsActiveDriver = [
      "DRIVER_ASSIGNED",
      "OTP_VERIFICATION_PENDING",
      "PICKUP_CONFIRMED",
      "IN_TRANSIT",
      "OUT_FOR_DELIVERY",
      "DELAYED",
      "DRIVER_REPLACEMENT_PENDING",
      "VERIFICATION_FAILED",
      "TRACKING_UNAVAILABLE",
    ].includes(status);

    let assignedDriverId: string | null = null;
    let assignedVehicleId: string | null = null;
    let activeAssignmentId: string | null = null;

    const waypoints = buildRouteWaypoints(
      { lat: wh.lat, lng: wh.lng },
      { lat: dest.lat, lng: dest.lng }
    );

    let routeProgress = 0;
    if (status === "DELIVERED") routeProgress = 1;
    else if (status === "OUT_FOR_DELIVERY") routeProgress = 0.84 + (i % 3) * 0.04;
    else if (status === "IN_TRANSIT") routeProgress = 0.25 + (i % 5) * 0.11;
    else if (status === "DELAYED") routeProgress = 0.42 + (i % 3) * 0.1;
    else if (status === "DRIVER_REPLACEMENT_PENDING") routeProgress = 0.52;
    else if (status === "TRACKING_UNAVAILABLE") routeProgress = 0.36;
    else if (status === "PICKUP_CONFIRMED") routeProgress = 0.05;

    const currentPoint = interpolatePoint(
      { lat: wh.lat, lng: wh.lng },
      { lat: dest.lat, lng: dest.lng },
      routeProgress
    );
    const headingDeg = computeBearingDeg(
      { lat: wh.lat, lng: wh.lng },
      { lat: dest.lat, lng: dest.lng }
    );

    const customerName = `${CUSTOMER_COMPANIES[i % CUSTOMER_COMPANIES.length]!} — Receiving Desk`;
    const customerMobile = `+91 9884${String(200000 + i * 1733).slice(0, 6)}`;

    // Assign driver + vehicle from available pool without conflicts
    if (needsActiveDriver && activePairIdx < 13) {
      const driver = drivers[activePairIdx]!;
      const vehicle = vehicles[activePairIdx]!;
      activePairIdx += 1;

      assignedDriverId = driver.id;
      assignedVehicleId = vehicle.id;

      const assignmentId = `asg_${String(i + 1).padStart(3, "0")}`;
      activeAssignmentId = assignmentId;
      const trackingToken = `trk_demo_${trackingId.toLowerCase()}`;

      const isVerificationPending =
        status === "OTP_VERIFICATION_PENDING" ||
        status === "DRIVER_ASSIGNED" ||
        status === "VERIFICATION_FAILED" ||
        status === "DRIVER_REPLACEMENT_PENDING";

      driver.assignedVehicleId = vehicle.id;
      driver.currentShipmentId = shipmentId;
      driver.availability = isVerificationPending
        ? "VERIFICATION_PENDING"
        : "ON_DUTY";
      driver.verificationStatus =
        status === "VERIFICATION_FAILED"
          ? "FAILED"
          : isVerificationPending
          ? "PENDING"
          : "VERIFIED";
      driver.lastKnownLocation = {
        lat: currentPoint.lat,
        lng: currentPoint.lng,
        city: routeProgress > 0.7 ? dest.city : wh.city,
      };

      vehicle.assignedDriverId = driver.id;
      vehicle.currentShipmentId = shipmentId;
      vehicle.availability = "IN_USE";
      vehicle.lastKnownLocation = {
        lat: currentPoint.lat,
        lng: currentPoint.lng,
        label: routeProgress > 0.7 ? `Near ${dest.city}` : `En route ${wh.city} → ${dest.city}`,
      };

      assignments.push({
        id: assignmentId,
        shipmentId,
        driverId: driver.id,
        vehicleId: vehicle.id,
        status:
          status === "DRIVER_REPLACEMENT_PENDING"
            ? "PENDING_HANDOVER"
            : isVerificationPending
            ? "PENDING_VERIFICATION"
            : "ACTIVE",
        trackingToken,
        trackingTokenExpiresAt: hoursFromNowIso(12),
        locationConsentGranted: !isVerificationPending && status !== "TRACKING_UNAVAILABLE",
        replacesAssignmentId: null,
        reassignmentReason:
          status === "DRIVER_REPLACEMENT_PENDING"
            ? "Shift duty hours limit reached on NH-44 corridor"
            : null,
        assignedAt: createdAt,
        activatedAt: isVerificationPending ? null : hoursAgoIso(1.5),
        endedAt: null,
        assignedBy: "Priya Natarajan (Operations Lead)",
      });

      const demoOtp = String(4800 + ((i * 73) % 900)).slice(0, 4);
      const challengeId = `chk_${String(i + 1).padStart(3, "0")}`;
      const challengeStatus =
        status === "VERIFICATION_FAILED"
          ? "FAILED"
          : isVerificationPending
          ? "PENDING"
          : "VERIFIED";

      challenges.push({
        id: challengeId,
        shipmentId,
        assignmentId,
        driverId: driver.id,
        language: driver.preferredLanguage,
        otpHash: hashOtpForDemo(demoOtp, challengeId),
        demoHintOtp: demoOtp,
        status: challengeStatus,
        attempts: status === "VERIFICATION_FAILED" ? 3 : challengeStatus === "VERIFIED" ? 1 : 0,
        maxAttempts: 5,
        resendCount: status === "VERIFICATION_FAILED" ? 1 : 0,
        lastSentAt: hoursAgoIso(0.5),
        expiresAt: hoursFromNowIso(2),
        verifiedAt: challengeStatus === "VERIFIED" ? hoursAgoIso(1.5) : null,
        pickupConfirmed: challengeStatus === "VERIFIED",
        isSimulation: true,
      });

      voiceCalls.push({
        id: `call_${String(i + 1).padStart(3, "0")}`,
        shipmentId,
        challengeId,
        driverId: driver.id,
        driverName: driver.fullName,
        maskedMobile: maskMobile(driver.mobile),
        language: driver.preferredLanguage,
        provider: i % 2 === 0 ? "EXOTEL_SIM" : "TWILIO_SIM",
        callStatus:
          status === "VERIFICATION_FAILED"
            ? "NO_ANSWER"
            : challengeStatus === "VERIFIED"
            ? "COMPLETED"
            : "ANSWERED",
        durationSeconds: status === "VERIFICATION_FAILED" ? 0 : 28 + (i % 15),
        retryCount: status === "VERIFICATION_FAILED" ? 2 : 0,
        smsDeliveryStatus: "DELIVERED",
        transcriptPreview: buildVoiceVerificationScript({
          language: driver.preferredLanguage,
          trackingId,
          otp: demoOtp,
        }),
        initiatedAt: hoursAgoIso(0.6),
        completedAt: status === "VERIFICATION_FAILED" ? null : hoursAgoIso(0.55),
        isSimulation: true,
      });

      notifications.push({
        id: `ntf_drv_${i + 1}`,
        shipmentId,
        shipmentTrackingId: trackingId,
        eventKey: `${shipmentId}:DRIVER_ASSIGNED`,
        recipientName: driver.fullName,
        recipientMaskedContact: maskMobile(driver.mobile),
        type: "SHIPMENT_CREATED",
        channel: "SMS",
        message: buildDriverSmsMessage({
          language: driver.preferredLanguage,
          trackingId,
          otp: "••••",
          verificationUrl: `/driver/verify/${trackingToken}`,
        }),
        status: "DELIVERED",
        timestamp: hoursAgoIso(0.6),
        isSimulation: true,
      });

      if (routeProgress > 0 && status !== "TRACKING_UNAVAILABLE") {
        locationUpdates.push({
          id: `loc_${String(i + 1).padStart(3, "0")}`,
          shipmentId,
          assignmentId,
          driverId: driver.id,
          lat: currentPoint.lat,
          lng: currentPoint.lng,
          accuracyMeters: 12,
          speedKmh: status === "DELAYED" ? 8 : 54,
          headingDeg,
          timestamp: hoursAgoIso(0.05),
          source: "SIMULATED_GPS",
        });
      }
    } else if (status === "DELIVERED" || needsActiveDriver) {
      // Historical completed assignment for delivered or overflow items
      const driver = drivers[(14 + (i % 5)) % 19]!;
      const vehicle = vehicles[(6 + (i % 7)) % 14]!;
      const assignmentId = `asg_hist_${String(i + 1).padStart(3, "0")}`;
      if (status !== "DELIVERED") {
        assignedDriverId = driver.id;
        assignedVehicleId = vehicle.id;
        activeAssignmentId = assignmentId;
      }
      assignments.push({
        id: assignmentId,
        shipmentId,
        driverId: driver.id,
        vehicleId: vehicle.id,
        status: status === "DELIVERED" ? "COMPLETED" : "ACTIVE",
        trackingToken: `trk_hist_${trackingId.toLowerCase()}`,
        trackingTokenExpiresAt: createdAt,
        locationConsentGranted: true,
        replacesAssignmentId: null,
        reassignmentReason: null,
        assignedAt: createdAt,
        activatedAt: createdAt,
        endedAt: status === "DELIVERED" ? expectedDeliveryAt : null,
        assignedBy: "Priya Natarajan (Operations Lead)",
      });
    }

    const delayReason =
      status === "DELAYED"
        ? i % 2 === 0
          ? "NH-48 toll plaza congestion near Sriperumbudur; +45 mins projected"
          : "Heavy monsoon rainfall slowing freight corridor near Ulundurpet"
        : null;

    const revisedEtaAt =
      status === "DELAYED" ? hoursFromNowIso(1.5) : null;

    const shipment: Shipment = {
      id: shipmentId,
      organizationId: organization.id,
      orderId,
      trackingId,
      customer: {
        id: `cus_${i + 1}`,
        name: customerName,
        mobile: customerMobile,
        companyName: CUSTOMER_COMPANIES[i % CUSTOMER_COMPANIES.length],
      },
      warehouseId: wh.id,
      pickupLocation: {
        lat: wh.lat,
        lng: wh.lng,
        address: wh.address,
        city: wh.city,
        state: wh.state,
      },
      deliveryLocation: {
        lat: dest.lat,
        lng: dest.lng,
        address: dest.address,
        city: dest.city,
        state: "Tamil Nadu",
        postalCode: dest.postal,
      },
      parcelCategory: category,
      parcelQuantity: 4 + (i % 18),
      parcelWeightKg: 45 + (i % 12) * 35,
      priority,
      status,
      scheduledDispatchAt,
      expectedDeliveryAt,
      revisedEtaAt,
      deliveredAt: status === "DELIVERED" ? expectedDeliveryAt : null,
      assignedDriverId,
      assignedVehicleId,
      activeAssignmentId,
      specialInstructions:
        priority === "CRITICAL"
          ? "Seal-verified delivery only. Call warehouse dock lead upon arrival."
          : "Standard pallet handling. Obtain digital gate pass at receiving bay.",
      routeProgress,
      routeWaypoints: waypoints,
      currentLocation:
        status === "CREATED" ||
        status === "AWAITING_ASSIGNMENT" ||
        status === "CANCELLED" ||
        status === "TRACKING_UNAVAILABLE"
          ? null
          : {
              lat: currentPoint.lat,
              lng: currentPoint.lng,
              speedKmh:
                status === "DELIVERED"
                  ? 0
                  : status === "DELAYED"
                  ? 9
                  : status === "IN_TRANSIT" || status === "OUT_FOR_DELIVERY"
                  ? 52 + (i % 14)
                  : 0,
              headingDeg,
              accuracyMeters: 14,
              updatedAt:
                status === "DELIVERED"
                  ? expectedDeliveryAt
                  : hoursAgoIso(status === "DELAYED" ? 0.35 : 0.04),
              source: "SIMULATED_GPS",
            },
      delayReason,
      createdAt,
      updatedAt: hoursAgoIso(0.05),
    };

    shipments.push(shipment);

    events.push({
      id: `evt_${i}_created`,
      shipmentId,
      type: "SHIPMENT_CREATED",
      title: "Shipment Registered",
      description: `Order ${orderId} registered at ${wh.name} bound for ${dest.city}.`,
      actor: "Dispatch Desk",
      timestamp: createdAt,
    });

    if (status === "DELAYED" && delayReason) {
      delayEvents.push({
        id: `dly_${i + 1}`,
        shipmentId,
        shipmentTrackingId: trackingId,
        reason: delayReason,
        ruleTriggered: i % 2 === 0 ? "ETA_EXCEEDS_COMMITMENT" : "STATIONARY_THRESHOLD",
        severity: i % 2 === 0 ? "HIGH" : "MEDIUM",
        delayMinutes: 45,
        revisedEtaAt: revisedEtaAt!,
        detectedAt: hoursAgoIso(0.3),
        resolved: false,
        resolvedAt: null,
        customerNotified: true,
      });

      events.push({
        id: `evt_${i}_delay`,
        shipmentId,
        type: "DELAY_DETECTED",
        title: "Delay Alert Triggered",
        description: delayReason,
        actor: "Delay Detection Engine",
        timestamp: hoursAgoIso(0.3),
      });

      notifications.push({
        id: `ntf_cust_delay_${i + 1}`,
        shipmentId,
        shipmentTrackingId: trackingId,
        eventKey: `${shipmentId}:DELAY_1`,
        recipientName: customerName,
        recipientMaskedContact: maskMobile(customerMobile),
        type: "SHIPMENT_DELAYED",
        channel: "SMS",
        message: `Your shipment ${trackingId} is experiencing a delay. Revised ETA updated in tracking portal. We apologize for the inconvenience.`,
        status: "DELIVERED",
        timestamp: hoursAgoIso(0.28),
        isSimulation: true,
      });
    }

    if (status === "DELIVERED") {
      events.push({
        id: `evt_${i}_delivered`,
        shipmentId,
        type: "DELIVERED",
        title: "Shipment Delivered",
        description: `Parcel verified and delivered at ${dest.address}.`,
        actor: "Assigned Driver",
        timestamp: expectedDeliveryAt,
      });

      notifications.push({
        id: `ntf_cust_deliv_${i + 1}`,
        shipmentId,
        shipmentTrackingId: trackingId,
        eventKey: `${shipmentId}:DELIVERED`,
        recipientName: customerName,
        recipientMaskedContact: maskMobile(customerMobile),
        type: "SHIPMENT_DELIVERED",
        channel: "SMS",
        message: `Your shipment ${trackingId} has been delivered to ${dest.city}. Thank you for shipping with Sarbajira Logistics.`,
        status: "DELIVERED",
        timestamp: expectedDeliveryAt,
        isSimulation: true,
      });
    }
  }

  // Initial Audit Logs
  auditLogs.push(
    {
      id: "aud_001",
      timestamp: hoursAgoIso(2.4),
      actorId: "usr_ops_01",
      actorName: "Priya Natarajan",
      actorRole: "OPERATIONS_MANAGER",
      action: "AUTH_SESSION_ESTABLISHED",
      entityType: "AUTH",
      entityId: "usr_ops_01",
      summary: "Operations Manager signed in to Logistics Control Centre (Demo MFA Verified).",
      ipOrOrigin: "10.24.18.42",
    },
    {
      id: "aud_002",
      timestamp: hoursAgoIso(0.6),
      actorId: "sys_voice",
      actorName: "Multilingual Voice Engine",
      actorRole: "SYSTEM",
      action: "VOICE_OTP_CHALLENGE_ISSUED",
      entityType: "VERIFICATION",
      entityId: "SHP-2026-1019",
      summary: "Automated Tamil/English voice OTP verification triggered for pickup confirmation.",
      ipOrOrigin: "internal-worker",
    },
    {
      id: "aud_003",
      timestamp: hoursAgoIso(0.3),
      actorId: "sys_delay",
      actorName: "Rule-Based Delay Detector",
      actorRole: "SYSTEM",
      action: "DELAY_THRESHOLD_EXCEEDED",
      entityType: "SHIPMENT",
      entityId: "SHP-2026-1015",
      summary: "ETA overrun detected on NH-48 corridor; automated customer delay SMS queued.",
      ipOrOrigin: "internal-worker",
    }
  );

  return {
    organization,
    warehouses,
    drivers,
    vehicles,
    shipments,
    assignments,
    challenges,
    voiceCalls,
    locationUpdates,
    events,
    notifications,
    delayEvents,
    auditLogs,
  };
}
