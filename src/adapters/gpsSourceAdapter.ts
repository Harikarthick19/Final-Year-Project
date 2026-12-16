export interface GpsReading {
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKmh: number | null;
  headingDeg: number | null;
  timestamp: string;
  source: "BROWSER_GEOLOCATION" | "SIMULATED_GPS" | "VEHICLE_HARDWARE";
}

export type GeolocationPermissionResult =
  | { ok: true; reading: GpsReading }
  | {
      ok: false;
      reason: "PERMISSION_DENIED" | "POSITION_UNAVAILABLE" | "TIMEOUT" | "UNSUPPORTED";
      message: string;
    };

/**
 * Consent-based browser Geolocation API adapter.
 * Explicitly reports permission denial, unavailable hardware, or browser suspension.
 * Prepared for future swap with native driver SDK or vehicle telematics hardware adapter.
 */
export async function requestBrowserGpsFix(
  timeoutMs = 10000
): Promise<GeolocationPermissionResult> {
  if (typeof window === "undefined" || !("geolocation" in navigator)) {
    return {
      ok: false,
      reason: "UNSUPPORTED",
      message:
        "Browser Geolocation API is unavailable in this environment. Use Simulated Driver GPS or Native App Adapter.",
    };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          ok: true,
          reading: {
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
            accuracyMeters: Math.round(pos.coords.accuracy || 20),
            speedKmh:
              pos.coords.speed !== null && !Number.isNaN(pos.coords.speed)
                ? Number((pos.coords.speed * 3.6).toFixed(1))
                : null,
            headingDeg:
              pos.coords.heading !== null && !Number.isNaN(pos.coords.heading)
                ? Math.round(pos.coords.heading)
                : null,
            timestamp: new Date(pos.timestamp).toISOString(),
            source: "BROWSER_GEOLOCATION",
          },
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          resolve({
            ok: false,
            reason: "PERMISSION_DENIED",
            message:
              "Location permission was denied. Enable browser location access to transmit authorized GPS updates.",
          });
          return;
        }
        if (err.code === err.TIMEOUT) {
          resolve({
            ok: false,
            reason: "TIMEOUT",
            message: "GPS fix timed out due to weak signal. Retry outdoors or verify signal.",
          });
          return;
        }
        resolve({
          ok: false,
          reason: "POSITION_UNAVAILABLE",
          message: "Device GPS coordinates are currently unavailable.",
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 10000,
      }
    );
  });
}

/**
 * Interface reserved for future dedicated vehicle telematics hardware or native mobile SDK.
 */
export interface VehicleTelemetryHardwareAdapter {
  providerName: string;
  connectVehicleUnit(vehicleId: string): Promise<{ connected: boolean }>;
  fetchLatestFix(vehicleId: string): Promise<GpsReading | null>;
}
