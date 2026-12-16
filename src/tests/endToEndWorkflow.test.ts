import { beforeEach, describe, expect, it } from "vitest";
import { useLogisticsStore } from "@/stores/logisticsStore";

describe("Mandatory End-to-End Shipment Lifecycle Workflow", () => {
  beforeEach(() => {
    useLogisticsStore.getState().resetDemoData();
  });

  it("executes full create -> voice OTP -> transit -> delay -> driver handover -> delivery flow", () => {
    const store = useLogisticsStore.getState();
    const wh = store.warehouses[0]!;
    const availableDrivers = store.drivers.filter(
      (d) => d.active && d.availability === "AVAILABLE" && !d.currentShipmentId
    );
    const availableVehicles = store.vehicles.filter(
      (v) => v.availability === "AVAILABLE" && !v.currentShipmentId
    );
    expect(availableDrivers.length).toBeGreaterThanOrEqual(2);
    expect(availableVehicles.length).toBeGreaterThanOrEqual(1);

    const firstDriver = availableDrivers[0]!;
    const replacementDriver = availableDrivers[1]!;
    const vehicle = availableVehicles[0]!;

    // 1. Admin creates shipment and assigns driver + vehicle
    const created = store.createShipment({
      orderId: "ORD-E2E-9001",
      customerName: "Kaveri Precision Components",
      customerMobile: "+91 98400 12345",
      warehouseId: wh.id,
      pickupAddress: wh.address,
      pickupCity: wh.city,
      pickupLat: wh.lat,
      pickupLng: wh.lng,
      deliveryAddress: "88 Avinashi Road, Coimbatore",
      deliveryCity: "Coimbatore",
      deliveryLat: 11.0246,
      deliveryLng: 77.0079,
      parcelCategory: "Industrial Machinery",
      parcelQuantity: 5,
      parcelWeightKg: 180,
      priority: "EXPRESS",
      scheduledDispatchAt: new Date().toISOString(),
      expectedDeliveryAt: new Date(Date.now() + 6 * 3600000).toISOString(),
      assignedDriverId: firstDriver.id,
      assignedVehicleId: vehicle.id,
      specialInstructions: "Handle with care",
    });

    expect(created.trackingToken).toBeTruthy();
    expect(created.challengeId).toBeTruthy();

    let state = useLogisticsStore.getState();
    const challenge1 = state.challenges.find(
      (c) => c.id === created.challengeId
    )!;
    expect(challenge1.demoHintOtp).toMatch(/^\d{4}$/);

    // 2. Wrong OTP fails safely without advancing shipment
    const wrongOtpRes = state.verifyDriverOtpAndConfirmPickup({
      token: created.trackingToken!,
      otp: "0000",
      confirmPickup: true,
    });
    expect(wrongOtpRes.ok).toBe(false);

    // 3. Correct OTP & explicit pickup confirmation transitions to IN_TRANSIT
    const okOtpRes = useLogisticsStore
      .getState()
      .verifyDriverOtpAndConfirmPickup({
        token: created.trackingToken!,
        otp: challenge1.demoHintOtp!,
        confirmPickup: true,
      });
    expect(okOtpRes.ok).toBe(true);

    state = useLogisticsStore.getState();
    const inTransitShipment = state.shipments.find(
      (s) => s.id === created.shipment.id
    )!;
    expect(inTransitShipment.status).toBe("IN_TRANSIT");
    const originalTrackingId = inTransitShipment.trackingId;

    // 4. GPS Simulation advances vehicle position
    const prevProgress = inTransitShipment.routeProgress;
    state.tickGpsSimulation();
    const movedShipment = useLogisticsStore
      .getState()
      .shipments.find((s) => s.id === created.shipment.id)!;
    expect(movedShipment.routeProgress).toBeGreaterThan(prevProgress);

    // 5. Admin simulates delay -> customer notification generated
    useLogisticsStore
      .getState()
      .simulateShipmentDelay(created.shipment.id, "Toll bottleneck", 40);
    state = useLogisticsStore.getState();
    const delayedShipment = state.shipments.find(
      (s) => s.id === created.shipment.id
    )!;
    expect(delayedShipment.status).toBe("DELAYED");
    expect(
      state.notifications.some(
        (n) =>
          n.shipmentId === created.shipment.id && n.type === "SHIPMENT_DELAYED"
      )
    ).toBe(true);

    // 6. Admin replaces driver while keeping vehicle and tracking ID unchanged
    const reassignRes = state.reassignDriver(created.shipment.id, {
      newDriverId: replacementDriver.id,
      reason: "Shift duty hours limit",
    });
    expect(reassignRes.ok).toBe(true);

    state = useLogisticsStore.getState();
    const handoverShipment = state.shipments.find(
      (s) => s.id === created.shipment.id
    )!;
    expect(handoverShipment.status).toBe("DRIVER_REPLACEMENT_PENDING");
    expect(handoverShipment.trackingId).toBe(originalTrackingId);
    expect(handoverShipment.assignedVehicleId).toBe(vehicle.id);

    // 7. Replacement driver verifies new OTP -> old token revoked, tracking continues
    const challenge2 = state.challenges.find(
      (c) => c.id === reassignRes.challengeId
    )!;
    const handoverOk = state.verifyDriverOtpAndConfirmPickup({
      token: reassignRes.trackingToken!,
      otp: challenge2.demoHintOtp!,
      confirmPickup: true,
    });
    expect(handoverOk.ok).toBe(true);

    state = useLogisticsStore.getState();
    const oldAssignment = state.assignments.find(
      (a) => a.trackingToken === created.trackingToken
    )!;
    expect(oldAssignment.status).toBe("REPLACED");

    // Previous driver can no longer submit authorized GPS updates
    const blockedUpdate = state.submitDriverLocation({
      token: created.trackingToken!,
      lat: 12.5,
      lng: 79.1,
      accuracyMeters: 10,
      speedKmh: 50,
      headingDeg: 90,
      source: "SIMULATED_GPS",
    });
    expect(blockedUpdate.ok).toBe(false);

    // 8. Mark shipment delivered -> vehicle & driver released
    state.markShipmentDelivered(created.shipment.id);
    state = useLogisticsStore.getState();
    const finalShipment = state.shipments.find(
      (s) => s.id === created.shipment.id
    )!;
    expect(finalShipment.status).toBe("DELIVERED");
    expect(
      state.vehicles.find((v) => v.id === vehicle.id)?.availability
    ).toBe("AVAILABLE");
  });

  it("supports two-step driver mobile OTP verify followed by pickup confirmation", () => {
    const store = useLogisticsStore.getState();
    const wh = store.warehouses[0]!;
    const driver = store.drivers.find(
      (d) => d.active && d.availability === "AVAILABLE" && !d.currentShipmentId
    )!;
    const vehicle = store.vehicles.find(
      (v) => v.availability === "AVAILABLE" && !v.currentShipmentId
    )!;

    const created = store.createShipment({
      orderId: "ORD-2STEP-01",
      customerName: "Nilgiri MedTech",
      customerMobile: "+91 98400 99887",
      warehouseId: wh.id,
      pickupAddress: wh.address,
      pickupCity: wh.city,
      pickupLat: wh.lat,
      pickupLng: wh.lng,
      deliveryAddress: "19 Mattuthavani Ring Road, Madurai",
      deliveryCity: "Madurai",
      deliveryLat: 9.9384,
      deliveryLng: 78.1558,
      parcelCategory: "Pharmaceuticals",
      parcelQuantity: 3,
      parcelWeightKg: 42,
      priority: "CRITICAL",
      scheduledDispatchAt: new Date().toISOString(),
      expectedDeliveryAt: new Date(Date.now() + 5 * 3600000).toISOString(),
      assignedDriverId: driver.id,
      assignedVehicleId: vehicle.id,
      specialInstructions: "Cold box seal",
    });

    const ch = useLogisticsStore
      .getState()
      .challenges.find((c) => c.id === created.challengeId)!;

    const otpRes = useLogisticsStore.getState().verifyDriverOtpOnly({
      token: created.trackingToken!,
      otp: ch.demoHintOtp!,
    });
    expect(otpRes.ok).toBe(true);

    const pickupRes = useLogisticsStore
      .getState()
      .confirmDriverPickup(created.trackingToken!);
    expect(pickupRes.ok).toBe(true);

    const updated = useLogisticsStore
      .getState()
      .shipments.find((s) => s.id === created.shipment.id)!;
    expect(updated.status).toBe("IN_TRANSIT");
  });

  it("auto-captures driver location and starts transit when driver confirms OTP in AI call", () => {
    const store = useLogisticsStore.getState();
    const wh = store.warehouses[0]!;
    const driver = store.drivers.find(
      (d) => d.active && d.availability === "AVAILABLE" && !d.currentShipmentId
    )!;
    const vehicle = store.vehicles.find(
      (v) => v.availability === "AVAILABLE" && !v.currentShipmentId
    )!;

    const created = store.createShipment({
      orderId: "ORD-VOICE-01",
      customerName: "Marina Distributors",
      customerMobile: "+91 98400 77665",
      warehouseId: wh.id,
      pickupAddress: wh.address,
      pickupCity: wh.city,
      pickupLat: wh.lat,
      pickupLng: wh.lng,
      deliveryAddress: "42 Five Roads Junction, Salem",
      deliveryCity: "Salem",
      deliveryLat: 11.6744,
      deliveryLng: 78.1378,
      parcelCategory: "Electronics",
      parcelQuantity: 4,
      parcelWeightKg: 65,
      priority: "EXPRESS",
      scheduledDispatchAt: new Date().toISOString(),
      expectedDeliveryAt: new Date(Date.now() + 5 * 3600000).toISOString(),
      assignedDriverId: driver.id,
      assignedVehicleId: vehicle.id,
      specialInstructions: "Voice confirm at dock",
    });

    const ch = useLogisticsStore
      .getState()
      .challenges.find((c) => c.id === created.challengeId)!;

    // Wrong spoken OTP returns error and allows retry
    const badVoiceRes = useLogisticsStore.getState().confirmVoiceCallOtp({
      challengeId: ch.id,
      spokenOtp: "0000",
    });
    expect(badVoiceRes.ok).toBe(false);

    // Correct spoken OTP succeeds immediately
    const voiceRes = useLogisticsStore.getState().confirmVoiceCallOtp({
      challengeId: ch.id,
      spokenOtp: ch.demoHintOtp!,
      detectedLocation: {
        lat: 13.115,
        lng: 80.155,
        accuracyMeters: 10,
        source: "BROWSER_GEOLOCATION",
      },
    });
    expect(voiceRes.ok).toBe(true);

    const stateAfter = useLogisticsStore.getState();
    const sh = stateAfter.shipments.find((s) => s.id === created.shipment.id)!;
    const asg = stateAfter.assignments.find((a) => a.id === sh.activeAssignmentId)!;
    expect(sh.status).toBe("IN_TRANSIT");
    expect(sh.currentLocation?.lat).toBe(13.115);
    expect(sh.currentLocation?.source).toBe("BROWSER_GEOLOCATION");
    expect(asg.locationConsentGranted).toBe(true);
  });
});
