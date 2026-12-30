"use client";

import * as React from "react";
import L from "leaflet";
import {
  Crosshair,
  Expand,
  Layers,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { resolveMapProviderCapabilities } from "@/adapters/mapProviderAdapter";
import { Button } from "@/components/ui/button";
import { cn, formatRelativeMinutes, formatTimeOnly } from "@/lib/utils";
import { calculateShipmentEta } from "@/services/etaService";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { MapProvider, Shipment, Warehouse } from "@/types/logistics";

export interface LogisticsMapProps {
  shipments: Shipment[];
  warehouses?: Warehouse[];
  selectedShipmentId?: string | null;
  onSelectShipment?: (shipmentId: string) => void;
  heightClass?: string;
  customerView?: boolean;
  showControls?: boolean;
  showLegend?: boolean;
  showBottomBar?: boolean;
  fitSelectedOnChange?: boolean;
}

const DEFAULT_CENTER: [number, number] = [11.35, 78.65];
const DEFAULT_ZOOM = 7;

function getTruckColor(sh: Shipment): string {
  if (sh.status === "DELAYED" || sh.status === "DRIVER_REPLACEMENT_PENDING") {
    return "#D97706";
  }
  if (
    sh.status === "OUT_FOR_DELIVERY" ||
    sh.status === "DELIVERED" ||
    sh.routeProgress >= 0.8
  ) {
    return "#16865C";
  }
  if (
    sh.status === "TRACKING_UNAVAILABLE" ||
    sh.status === "CREATED" ||
    sh.status === "AWAITING_ASSIGNMENT"
  ) {
    return "#6E6E73";
  }
  return "#0071E3";
}

function buildTruckIcon(color: string, isSelected: boolean): L.DivIcon {
  const size = isSelected ? 36 : 30;
  const ring = isSelected ? "0 0 0 4px rgba(0,113,227,0.28)" : "0 2px 8px rgba(0,0,0,0.22)";
  return L.divIcon({
    className: "logicore-truck-marker",
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;color:#ffffff;transition:transform 200ms ease;">
      <svg width="${isSelected ? 18 : 15}" height="${isSelected ? 18 : 15}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
        <path d="M15 18H9"/>
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
        <circle cx="17" cy="18" r="2"/>
        <circle cx="7" cy="18" r="2"/>
      </svg>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function buildWarehouseIcon(): L.DivIcon {
  return L.divIcon({
    className: "logicore-wh-marker",
    html: `<div style="width:28px;height:28px;border-radius:8px;background:#1D1D1F;border:2px solid #ffffff;color:#ffffff;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.25);">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
        <path d="M6 18h12"/><path d="M6 14h12"/>
      </svg>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function buildDestinationIcon(): L.DivIcon {
  return L.divIcon({
    className: "logicore-dest-marker",
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:#16865C;border:2px solid #ffffff;color:#ffffff;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.25);">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
        <circle cx="12" cy="10" r="3"/>
      </svg>
    </div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

export default function LogisticsMap({
  shipments,
  warehouses = [],
  selectedShipmentId = null,
  onSelectShipment,
  heightClass = "h-[480px]",
  customerView = false,
  showControls = true,
  showLegend = false,
  showBottomBar = false,
  fitSelectedOnChange = true,
}: LogisticsMapProps) {
  const mapContainerRef = React.useRef<HTMLDivElement | null>(null);
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = React.useRef<L.Map | null>(null);
  const layerGroupRef = React.useRef<L.LayerGroup | null>(null);
  const lastFittedIdRef = React.useRef<string | null>(null);

  const mapProvider = useLogisticsStore((s) => s.mapProvider);
  const setMapProvider = useLogisticsStore((s) => s.setMapProvider);
  const drivers = useLogisticsStore((s) => s.drivers);

  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [providerMenuOpen, setProviderMenuOpen] = React.useState(false);
  const [internalSelectedId, setInternalSelectedId] = React.useState<string | null>(
    selectedShipmentId
  );

  const activeSelectedId = selectedShipmentId ?? internalSelectedId;
  const providerCaps = resolveMapProviderCapabilities(mapProvider);

  const selectedShipment = React.useMemo(
    () => shipments.find((s) => s.id === activeSelectedId) ?? null,
    [shipments, activeSelectedId]
  );

  // Initialize Leaflet map once
  React.useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Render markers and routes
  React.useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (!customerView) {
      warehouses.forEach((wh) => {
        const marker = L.marker([wh.lat, wh.lng], {
          icon: buildWarehouseIcon(),
        });
        marker.bindTooltip(`${wh.name}`, { direction: "top", offset: [0, -10] });
        marker.addTo(group);
      });
    }

    if (selectedShipment) {
      const origin: [number, number] = [
        selectedShipment.pickupLocation.lat,
        selectedShipment.pickupLocation.lng,
      ];
      const dest: [number, number] = [
        selectedShipment.deliveryLocation.lat,
        selectedShipment.deliveryLocation.lng,
      ];
      const current: [number, number] = selectedShipment.currentLocation
        ? [
            selectedShipment.currentLocation.lat,
            selectedShipment.currentLocation.lng,
          ]
        : origin;

      // Completed route segment
      L.polyline([origin, current], {
        color: selectedShipment.status === "DELAYED" ? "#D97706" : "#0071E3",
        weight: 4.5,
        opacity: 0.92,
      }).addTo(group);

      // Remaining route segment
      L.polyline([current, dest], {
        color: "#6E6E73",
        weight: 3,
        dashArray: "6 7",
        opacity: 0.85,
      }).addTo(group);

      if (customerView) {
        L.marker(origin, { icon: buildWarehouseIcon() })
          .bindTooltip(`Origin: ${selectedShipment.pickupLocation.city}`)
          .addTo(group);
      }

      L.marker(dest, { icon: buildDestinationIcon() })
        .bindTooltip(`Destination: ${selectedShipment.deliveryLocation.city}`)
        .addTo(group);

      if (fitSelectedOnChange && lastFittedIdRef.current !== selectedShipment.id) {
        lastFittedIdRef.current = selectedShipment.id;
        map.fitBounds([origin, dest], { padding: [55, 55], maxZoom: 11 });
      }
    }

    shipments.forEach((sh) => {
      if (sh.status === "CANCELLED") return;
      const lat = sh.currentLocation?.lat ?? sh.pickupLocation.lat;
      const lng = sh.currentLocation?.lng ?? sh.pickupLocation.lng;
      const isSelected = sh.id === activeSelectedId;
      const color = getTruckColor(sh);

      const marker = L.marker([lat, lng], {
        icon: buildTruckIcon(color, isSelected),
        zIndexOffset: isSelected ? 500 : 0,
      });

      marker.on("click", () => {
        setInternalSelectedId(sh.id);
        onSelectShipment?.(sh.id);
      });

      marker.bindTooltip(
        `${sh.trackingId} • ${sh.pickupLocation.city} → ${sh.deliveryLocation.city}`,
        { direction: "top", offset: [0, -12] }
      );

      marker.addTo(group);
    });

    if (!customerView) {
      drivers.forEach((drv) => {
        if (
          !drv.lastKnownLocation ||
          drv.lastKnownLocation.city !== "Live Mobile GPS"
        ) {
          return;
        }
        const liveIcon = L.divIcon({
          className: "logicore-live-driver-pin",
          html: `<div style="width:26px;height:26px;border-radius:9999px;background:#10b981;border:2.5px solid #ffffff;box-shadow:0 0 0 6px rgba(16,185,129,0.28);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:11px;font-weight:700;">📱</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        L.marker([drv.lastKnownLocation.lat, drv.lastKnownLocation.lng], {
          icon: liveIcon,
          zIndexOffset: 650,
        })
          .bindTooltip(
            `📱 ${drv.fullName} — Live Phone GPS (${drv.lastKnownLocation.lat}, ${drv.lastKnownLocation.lng})`,
            { direction: "top", offset: [0, -12] }
          )
          .addTo(group);
      });
    }
  }, [
    shipments,
    warehouses,
    drivers,
    selectedShipment,
    activeSelectedId,
    customerView,
    onSelectShipment,
    fitSelectedOnChange,
  ]);

  const handleRecenterVehicle = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (selectedShipment?.currentLocation) {
      map.setView(
        [selectedShipment.currentLocation.lat, selectedShipment.currentLocation.lng],
        10
      );
      return;
    }
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
  };

  const handleFitCompleteRoute = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (selectedShipment) {
      map.fitBounds(
        [
          [selectedShipment.pickupLocation.lat, selectedShipment.pickupLocation.lng],
          [selectedShipment.deliveryLocation.lat, selectedShipment.deliveryLocation.lng],
        ],
        { padding: [55, 55], maxZoom: 11 }
      );
      return;
    }
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
  };

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      await wrapperRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
    setTimeout(() => mapInstanceRef.current?.invalidateSize(), 150);
  };

  const selectedDriver = selectedShipment?.assignedDriverId
    ? drivers.find((d) => d.id === selectedShipment.assignedDriverId)
    : null;
  const selectedEta = selectedShipment
    ? calculateShipmentEta(selectedShipment)
    : null;

  return (
    <div
      ref={wrapperRef}
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[#E5E5EA] bg-[#EAECEF] dark:border-[#2A2D34] dark:bg-[#14161A]",
        isFullscreen ? "h-screen w-screen rounded-none" : heightClass
      )}
    >
      {/* Top-Right Compact Controls */}
      {showControls && (
        <div className="absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-xl border border-[#E5E5EA] bg-white/95 p-1 shadow-sm backdrop-blur-md dark:border-[#2A2D34] dark:bg-[#1A1C20]/95">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            onClick={() => mapInstanceRef.current?.zoomIn()}
            aria-label="Zoom in"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            onClick={() => mapInstanceRef.current?.zoomOut()}
            aria-label="Zoom out"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            onClick={handleRecenterVehicle}
            aria-label="Recenter vehicle"
            title="Recenter vehicle"
          >
            <Crosshair className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            onClick={handleFitCompleteRoute}
            aria-label="Fit complete route"
            title="Fit complete route"
          >
            <Expand className="h-4 w-4" />
          </Button>

          {/* Compact Map Provider Settings Menu */}
          <div className="relative">
            <Button
              variant={providerMenuOpen ? "secondary" : "ghost"}
              size="icon"
              className="h-8 w-8 rounded-lg"
              onClick={() => setProviderMenuOpen((v) => !v)}
              aria-label="Map provider settings"
              title={`Map provider: ${providerCaps.label}`}
            >
              <Layers className="h-4 w-4" />
            </Button>
            {providerMenuOpen && (
              <div className="absolute right-0 top-10 w-52 rounded-xl border border-[#E5E5EA] bg-white p-1.5 shadow-lg dark:border-[#2A2D34] dark:bg-[#1A1C20]">
                <p className="px-2.5 py-1 text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
                  Map Provider
                </p>
                {(
                  [
                    { id: "osm", label: "OpenStreetMap" },
                    { id: "google", label: "Google Maps" },
                    { id: "apple", label: "Apple Maps" },
                  ] as Array<{ id: MapProvider; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMapProvider(item.id);
                      setProviderMenuOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                      mapProvider === item.id
                        ? "bg-[#0071E3]/10 font-medium text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]"
                        : "text-[#1D1D1F] hover:bg-[#F5F5F7] dark:text-[#F5F5F7] dark:hover:bg-[#23262B]"
                    )}
                  >
                    <span>{item.label}</span>
                    {mapProvider === item.id && <span>✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            onClick={toggleFullscreen}
            aria-label="Toggle fullscreen"
            title="Fullscreen"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
        </div>
      )}

      {/* Map Canvas */}
      <div ref={mapContainerRef} className="h-full w-full" />

      {/* Discreet Map Legend */}
      {showLegend && (
        <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-wrap items-center gap-3 rounded-xl border border-[#E5E5EA] bg-white/92 px-3 py-1.5 text-xs font-medium text-[#1D1D1F] shadow-xs backdrop-blur-md dark:border-[#2A2D34] dark:bg-[#1A1C20]/92 dark:text-[#F5F5F7]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0071E3]" /> In transit
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" /> Delayed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#16865C]" /> Near destination
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#6E6E73]" /> Unavailable
          </span>
        </div>
      )}

      {/* Sleek Compact Bottom Route Summary Bar (Never covers the route) */}
      {showBottomBar && selectedShipment && (
        <div className="absolute inset-x-3 bottom-3 z-[400] flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E5EA] bg-white/95 px-4 py-2.5 text-xs shadow-md backdrop-blur-md dark:border-[#2A2D34] dark:bg-[#1A1C20]/95">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <div>
              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Shipment </span>
              <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                {selectedShipment.trackingId}
              </span>
            </div>
            {!customerView && selectedDriver && (
              <div>
                <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Driver </span>
                <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {selectedDriver.fullName}
                </span>
              </div>
            )}
            <div>
              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Expected arrival </span>
              <span className="font-semibold tabular-nums text-[#0071E3] dark:text-[#409CFF]">
                {formatTimeOnly(
                  selectedShipment.revisedEtaAt ?? selectedEta?.estimatedArrivalIso
                )}
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Remaining </span>
              <span className="font-semibold tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                {selectedEta?.remainingDistanceKm ?? 0} km
              </span>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-[#A1A1AA]">Updated </span>
              <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                {formatRelativeMinutes(selectedShipment.currentLocation?.updatedAt)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
