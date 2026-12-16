import { haversineKm } from "@/lib/utils";
import type { Shipment } from "@/types/logistics";

export interface EtaEstimationResult {
  remainingDistanceKm: number;
  estimatedMinutesRemaining: number;
  estimatedArrivalIso: string;
  averageSpeedKmh: number;
  trafficFactor: number;
  method: "RULE_BASED_HAVERSINE_V1";
  mlReadyFeatures: {
    routeProgress: number;
    priorityWeight: number;
    distanceKm: number;
    hourOfDay: number;
  };
}

/**
 * Rule-based ETA estimation service with structured feature extraction
 * prepared for future ML travel-time models once historical telemetry scales.
 */
export function calculateShipmentEta(
  shipment: Shipment,
  referenceTime = new Date()
): EtaEstimationResult {
  const currentPos = shipment.currentLocation ?? {
    lat: shipment.pickupLocation.lat,
    lng: shipment.pickupLocation.lng,
    speedKmh: 0,
  };

  const straightKm = haversineKm(currentPos, shipment.deliveryLocation);
  // Road-network detour multiplier for Tamil Nadu highway & arterial corridors
  const roadDistanceKm = Number((straightKm * 1.18).toFixed(1));

  const hour = referenceTime.getHours();
  const isPeakTraffic =
    (hour >= 8 && hour <= 11) || (hour >= 17 && hour <= 21);
  const trafficFactor = isPeakTraffic ? 1.24 : 1.0;

  const baseSpeedKmh =
    currentPos.speedKmh > 12
      ? currentPos.speedKmh
      : shipment.priority === "CRITICAL"
      ? 54
      : shipment.priority === "EXPRESS"
      ? 48
      : 42;

  const effectiveSpeedKmh = Math.max(18, baseSpeedKmh / trafficFactor);
  const remainingMinutes =
    shipment.status === "DELIVERED"
      ? 0
      : Math.max(8, Math.round((roadDistanceKm / effectiveSpeedKmh) * 60));

  const arrival = new Date(referenceTime.getTime() + remainingMinutes * 60000);

  return {
    remainingDistanceKm: roadDistanceKm,
    estimatedMinutesRemaining: remainingMinutes,
    estimatedArrivalIso: arrival.toISOString(),
    averageSpeedKmh: Number(effectiveSpeedKmh.toFixed(1)),
    trafficFactor,
    method: "RULE_BASED_HAVERSINE_V1",
    mlReadyFeatures: {
      routeProgress: shipment.routeProgress,
      priorityWeight:
        shipment.priority === "CRITICAL"
          ? 3
          : shipment.priority === "EXPRESS"
          ? 2
          : 1,
      distanceKm: roadDistanceKm,
      hourOfDay: hour,
    },
  };
}
