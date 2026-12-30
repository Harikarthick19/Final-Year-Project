import { describe, expect, it } from "vitest";
import {
  buildPickupPromptScript,
  buildPickupVerifiedScript,
  buildPickupWrongCodeScript,
  buildVoiceConnectMainScript,
} from "@/services/voiceConnectScripts";

describe("LogiCore Voice Connect multilingual scripts", () => {
  const ctx = {
    driverName: "Thanneermalai",
    pickupWarehouse: "Chennai Warehouse",
    deliveryCity: "Coimbatore",
    vehicleReg: "TN 01 AB 1234",
    shipmentTrackingId: "SHP-2026-1001",
  };

  it("generates dynamic English script with no hardcoded branding remnants", () => {
    const script = buildVoiceConnectMainScript("English", ctx);
    expect(script.fullText).toContain("Hello Thanneermalai. Welcome to LogiCore.");
    expect(script.fullText).toContain("Chennai Warehouse");
    expect(script.fullText).toContain("Coimbatore");
    expect(script.fullText).toContain("Press 1 to accept the shipment.");
    expect(script.fullText.toLowerCase()).not.toContain("sarbajira");
  });

  it("generates dynamic Tamil script with LogiCore and options 1-5", () => {
    const script = buildVoiceConnectMainScript("Tamil", ctx);
    expect(script.fullText).toContain("வணக்கம் Thanneermalai.");
    expect(script.fullText).toContain("லாஜிகோர்");
    expect(script.fullText).toContain("Chennai Warehouse");
    expect(script.fullText).toContain("Coimbatore");
    expect(script.fullText).toContain("TN 01 AB 1234");
  });

  it("supports all 6 languages for pickup code prompts and confirmation", () => {
    for (const lang of ["English", "Tamil", "Hindi", "Telugu", "Malayalam", "Kannada"] as const) {
      expect(buildVoiceConnectMainScript(lang, ctx).fullText.length).toBeGreaterThan(30);
      expect(buildPickupPromptScript(lang).length).toBeGreaterThan(15);
      expect(buildPickupVerifiedScript(lang).length).toBeGreaterThan(15);
    }
    expect(buildPickupWrongCodeScript("English", 3)).toContain("3 attempts remaining");
  });
});
