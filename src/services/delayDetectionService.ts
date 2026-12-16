import { DELAY_DETECTION_CONFIG } from "@/config/constants";
import { haversineKm } from "@/lib/utils";
import type { DelayEvent, DelaySeverity, Shipment } from "@/types/logistics";
import { calculateShipmentEta } from "@/services/etaService";

export interface DelayRuleEvaluation {
  isDelayed: boolean;
  ruleTriggered: DelayEvent["ruleTriggered"] | null;
  severity: DelaySeverity;
  delayMinutes: number;
  reason: string;
  revisedEtaIso: string;
}

/**
 * Deterministic rule-based delay detector.
 * Evaluates ETA overrun, stale GPS signals, stationary vehicle duration,
 * dispatch slippage, and route deviation without claiming AI/ML training.
 */
export function evaluateShipmentDelayRules(
  shipment: Shipment,
  now = new Date()
): DelayRuleEvaluation {
  if (shipment.status === "DELIVERED" || shipment.status === "CANCELLED") {
    return {
      isDelayed: false,
      ruleTriggered: null,
      severity: "LOW",
      delayMinutes: 0,
      reason: "Shipment already terminal.",
      revisedEtaIso: shipment.expectedDeliveryAt,
    };
  }

  const eta = calculateShipmentEta(shipment, now);
  const committedMs = new Date(shipment.expectedDeliveryAt).getTime();
  const revisedMs = new Date(eta.estimatedArrivalIso).getTime();
  const diffMins = Math.round((revisedMs - committedMs) / 60000);

  // 1. Stale location signal check during active transit
  if (
    shipment.currentLocation &&
    (shipment.status === "IN_TRANSIT" || shipment.status === "OUT_FOR_DELIVERY")
  ) {
    const lastGpsMs = new Date(shipment.currentLocation.updatedAt).getTime();
    const staleMinutes = Math.round((now.getTime() - lastGpsMs) / 60000);
    if (staleMinutes > DELAY_DETECTION_CONFIG.staleLocationThresholdMinutes) {
      return {
        isDelayed: true,
        ruleTriggered: "STALE_GPS_SIGNAL",
        severity: staleMinutes > 35 ? "HIGH" : "MEDIUM",
        delayMinutes: Math.max(diffMins, staleMinutes),
        reason: `GPS telemetry silent for ${staleMinutes} minutes (threshold ${DELAY_DETECTION_CONFIG.staleLocationThresholdMinutes}m).`,
        revisedEtaIso: new Date(
          Math.max(revisedMs, now.getTime() + 45 * 60000)
        ).toISOString(),
      };
    }

    // 2. Stationary vehicle threshold (does not auto-mark Delivery Failed)
    if (shipment.currentLocation.speedKmh < 2 && shipment.routeProgress > 0.05 && shipment.routeProgress < 0.96) {
      // Check deviation from direct corridor
      const midpoint = {
        lat: (shipment.pickupLocation.lat + shipment.deliveryLocation.lat) / 2,
        lng: (shipment.pickupLocation.lng + shipment.deliveryLocation.lng) / 2,
      };
      const corridorHalfSpan =
        haversineKm(shipment.pickupLocation, shipment.deliveryLocation) / 2;
      const distFromMid = haversineKm(shipment.currentLocation, midpoint);
      if (
        distFromMid >
        corridorHalfSpan + DELAY_DETECTION_CONFIG.routeDeviationThresholdKm
      ) {
        return {
          isDelayed: true,
          ruleTriggered: "ROUTE_DEVIATION",
          severity: "HIGH",
          delayMinutes: Math.max(diffMins, 30),
          reason: `Vehicle deviated beyond ${DELAY_DETECTION_CONFIG.routeDeviationThresholdKm} km corridor tolerance.`,
          revisedEtaIso: new Date(revisedMs + 30 * 60000).toISOString(),
        };
      }
    }
  }

  // 3. Dispatch slippage check
  const scheduledDispatchMs = new Date(shipment.scheduledDispatchAt).getTime();
  if (
    (shipment.status === "CREATED" ||
      shipment.status === "AWAITING_ASSIGNMENT" ||
      shipment.status === "DRIVER_ASSIGNED" ||
      shipment.status === "OTP_VERIFICATION_PENDING") &&
    now.getTime() - scheduledDispatchMs >
      DELAY_DETECTION_CONFIG.dispatchDelayThresholdMinutes * 60000
  ) {
    const slipMins = Math.round(
      (now.getTime() - scheduledDispatchMs) / 60000
    );
    return {
      isDelayed: true,
      ruleTriggered: "DISPATCH_DELAYED",
      severity: slipMins > 90 ? "CRITICAL" : "MEDIUM",
      delayMinutes: slipMins,
      reason: `Warehouse dispatch overdue by ${slipMins} minutes.`,
      revisedEtaIso: new Date(committedMs + slipMins * 60000).toISOString(),
    };
  }

  // 4. Committed ETA overrun
  if (diffMins > 15) {
    const severity: DelaySeverity =
      diffMins > 90 ? "CRITICAL" : diffMins > 45 ? "HIGH" : "MEDIUM";
    return {
      isDelayed: true,
      ruleTriggered: "ETA_EXCEEDS_COMMITMENT",
      severity,
      delayMinutes: diffMins,
      reason: `Projected arrival exceeds committed delivery SLA by ${diffMins} minutes.`,
      revisedEtaIso: eta.estimatedArrivalIso,
    };
  }

  return {
    isDelayed: false,
    ruleTriggered: null,
    severity: "LOW",
    delayMinutes: 0,
    reason: "Within scheduled SLA corridor.",
    revisedEtaIso: eta.estimatedArrivalIso,
  };
}
