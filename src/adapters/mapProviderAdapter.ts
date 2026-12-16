import type { MapProvider } from "@/types/logistics";

export interface MapProviderCapabilities {
  provider: MapProvider;
  label: string;
  configured: boolean;
  supportsTrafficLayer: boolean;
  supportsClustering: boolean;
  fallbackActive: boolean;
  attribution: string;
  statusMessage: string;
}

export function getGoogleMapsKey(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() || "";
}

export function getAppleMapKitToken(): string {
  return process.env.NEXT_PUBLIC_APPLE_MAPKIT_TOKEN?.trim() || "";
}

export function getDefaultMapProvider(): MapProvider {
  const envVal = process.env.NEXT_PUBLIC_DEFAULT_MAP_PROVIDER;
  if (envVal === "google" || envVal === "apple" || envVal === "osm") {
    return envVal;
  }
  return "osm";
}

/**
 * Inspects runtime capability for the requested map provider.
 * Never renders an empty canvas when third-party keys are absent;
 * cleanly triggers OpenStreetMap fallback with clear status metadata.
 */
export function resolveMapProviderCapabilities(
  selected: MapProvider
): MapProviderCapabilities {
  const googleKey = getGoogleMapsKey();
  const appleToken = getAppleMapKitToken();

  if (selected === "google") {
    const configured = googleKey.length > 0;
    return {
      provider: "google",
      label: "Google Maps JS + Routes",
      configured,
      supportsTrafficLayer: configured,
      supportsClustering: true,
      fallbackActive: !configured,
      attribution: configured
        ? "Map data © Google"
        : "© OpenStreetMap contributors (Google Maps key not configured — active OSM fallback)",
      statusMessage: configured
        ? "Google Maps adapter ready with live route polylines & traffic overlay."
        : "Google Maps API key omitted. Rendering identical coordinates on OpenStreetMap fallback.",
    };
  }

  if (selected === "apple") {
    const configured = appleToken.length > 0;
    return {
      provider: "apple",
      label: "Apple MapKit JS",
      configured,
      supportsTrafficLayer: false,
      supportsClustering: true,
      fallbackActive: !configured,
      attribution: configured
        ? "Apple Maps"
        : "© OpenStreetMap contributors (Apple MapKit JS token not configured — active OSM fallback)",
      statusMessage: configured
        ? "Apple MapKit JS adapter active for annotations & route overlays."
        : "Apple MapKit JS token omitted. Rendering identical coordinates on OpenStreetMap fallback.",
    };
  }

  return {
    provider: "osm",
    label: "OpenStreetMap (Dev & Fallback)",
    configured: true,
    supportsTrafficLayer: false,
    supportsClustering: true,
    fallbackActive: false,
    attribution: "© OpenStreetMap contributors",
    statusMessage: "OpenStreetMap tile layer active with deterministic route overlays.",
  };
}
