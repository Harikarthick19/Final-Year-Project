import { describe, expect, it } from "vitest";
import { resolveMapProviderCapabilities } from "@/adapters/mapProviderAdapter";
import { getCitiesForState } from "@/config/indiaLocations";
import { createSeedDataset } from "@/mocks/seedData";
import { computeDashboardKpis } from "@/services/analyticsService";
import { evaluateShipmentDelayRules } from "@/services/delayDetectionService";
import { calculateShipmentEta } from "@/services/etaService";
import {
  buildVoiceConfirmedScript,
  buildVoiceVerificationScript,
  buildVoiceWrongOtpScript,
  formatIdForSpeech,
  parseSpokenOtpDigits,
} from "@/services/voiceTemplates";

describe("Logistics Core Domain Services", () => {
  it("seeds 3 warehouses, 20 drivers, 15 vehicles, and 50 shipments", () => {
    const seed = createSeedDataset();
    expect(seed.warehouses).toHaveLength(3);
    expect(seed.drivers).toHaveLength(20);
    expect(seed.vehicles).toHaveLength(15);
    expect(seed.shipments).toHaveLength(50);
  });

  it("computes KPI metrics directly from underlying state", () => {
    const seed = createSeedDataset();
    const kpis = computeDashboardKpis({
      shipments: seed.shipments,
      drivers: seed.drivers,
      vehicles: seed.vehicles,
      challenges: seed.challenges,
    });
    expect(kpis.totalShipments).toBe(50);
    expect(kpis.deliveredShipments).toBeGreaterThan(0);
    expect(kpis.delayedShipments).toBeGreaterThan(0);
    expect(kpis.deliverySuccessRate).toBeGreaterThan(0);
  });

  it("calculates rule-based ETA and detects stale GPS or ETA overrun", () => {
    const seed = createSeedDataset();
    const active = seed.shipments.find((s) => s.status === "IN_TRANSIT")!;
    const eta = calculateShipmentEta(active);
    expect(eta.remainingDistanceKm).toBeGreaterThan(0);
    expect(eta.estimatedMinutesRemaining).toBeGreaterThan(0);

    const staleShipment = {
      ...active,
      currentLocation: {
        ...active.currentLocation!,
        updatedAt: new Date(Date.now() - 45 * 60000).toISOString(),
      },
    };
    const delayEval = evaluateShipmentDelayRules(staleShipment);
    expect(delayEval.isDelayed).toBe(true);
    expect(delayEval.ruleTriggered).toBe("STALE_GPS_SIGNAL");
  });

  it("generates multilingual AI voice scripts including success and wrong-OTP replies", () => {
    const en = buildVoiceVerificationScript({
      language: "English",
      trackingId: "SHP-2026-1001",
    });
    const ta = buildVoiceVerificationScript({
      language: "Tamil",
      trackingId: "SHP-2026-1001",
    });
    expect(en).toContain("S, H, P, 2 0 2 6, 1 0 0 1");
    expect(ta).toContain("வணக்கம்");

    expect(
      buildVoiceConfirmedScript({ language: "English", trackingId: "SHP-2026-1001" })
    ).toContain("Your verification has been successful");
    expect(buildVoiceConfirmedScript({ language: "Tamil", trackingId: "SHP-2026-1001" })).toContain(
      "வெற்றிகரமாக"
    );

    expect(buildVoiceWrongOtpScript("English")).toContain("The OTP is wrong");
    expect(buildVoiceWrongOtpScript("Tamil")).toContain("தவறானது");

    expect(formatIdForSpeech("SHS-402")).toBe("S, H, S, 4 0 2");
    expect(formatIdForSpeech("SHP-2026-1001")).toBe("S, H, P, 2 0 2 6, 1 0 0 1");
    expect(parseSpokenOtpDigits("four to ate nine")).toBe("4289");
  });

  it("provides pan-India state and city lookup", () => {
    const kaCities = getCitiesForState("Karnataka");
    const mhCities = getCitiesForState("Maharashtra");
    expect(kaCities.some((c) => c.city === "Bengaluru")).toBe(true);
    expect(mhCities.some((c) => c.city === "Mumbai")).toBe(true);
  });

  it("falls back cleanly to OpenStreetMap when Google or Apple keys are omitted", () => {
    const googleCaps = resolveMapProviderCapabilities("google");
    const appleCaps = resolveMapProviderCapabilities("apple");
    expect(googleCaps.fallbackActive).toBe(true);
    expect(appleCaps.fallbackActive).toBe(true);
  });
});
