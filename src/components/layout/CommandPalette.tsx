"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import {
  LayoutDashboard,
  MapPin,
  Package,
  PhoneCall,
  Plus,
  Search,
  Settings,
  Truck,
  Users,
} from "lucide-react";
import { useLogisticsStore } from "@/stores/logisticsStore";

export function CommandPalette() {
  const router = useRouter();
  const open = useLogisticsStore((s) => s.commandPaletteOpen);
  const setOpen = useLogisticsStore((s) => s.setCommandPaletteOpen);
  const shipments = useLogisticsStore((s) => s.shipments);
  const drivers = useLogisticsStore((s) => s.drivers);
  const vehicles = useLogisticsStore((s) => s.vehicles);
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!open);
      }
      if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen]);

  if (!open) return null;

  const navigate = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  const quickRoutes = [
    { label: "Overview", href: "/admin/dashboard", icon: LayoutDashboard },
    { label: "New Shipment", href: "/admin/shipments/create", icon: Plus },
    { label: "Shipments", href: "/admin/shipments", icon: Package },
    { label: "Live Tracking", href: "/admin/live-tracking", icon: MapPin },
    { label: "Drivers & Vehicles", href: "/admin/drivers", icon: Users },
    { label: "Verification", href: "/admin/voice-verification", icon: PhoneCall },
    { label: "Settings", href: "/admin/settings", icon: Settings },
  ];

  const matchedShipments = shipments
    .filter((s) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        s.trackingId.toLowerCase().includes(q) ||
        s.orderId.toLowerCase().includes(q) ||
        s.deliveryLocation.city.toLowerCase().includes(q) ||
        s.customer.name.toLowerCase().includes(q)
      );
    })
    .slice(0, 5);

  const matchedDrivers = drivers
    .filter((d) =>
      query.trim()
        ? d.fullName.toLowerCase().includes(query.toLowerCase())
        : false
    )
    .slice(0, 4);

  const matchedVehicles = vehicles
    .filter((v) =>
      query.trim()
        ? v.registrationNumber.toLowerCase().includes(query.toLowerCase())
        : false
    )
    .slice(0, 3);

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-start justify-center bg-black/45 pt-24 backdrop-blur-[2px]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[92vw] max-w-xl overflow-hidden rounded-2xl border border-[#E5E5EA] bg-white shadow-2xl dark:border-[#2A2D34] dark:bg-[#1A1C20]"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Search Logistics" shouldFilter={false}>
          <div className="flex items-center border-b border-[#E5E5EA] px-4 dark:border-[#2A2D34]">
            <Search className="mr-3 h-4 w-4 text-[#6E6E73]" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Search shipment ID, customer, driver, or vehicle..."
              className="h-12 w-full bg-transparent text-sm text-[#1D1D1F] outline-none placeholder:text-[#6E6E73] dark:text-[#F5F5F7]"
            />
            <kbd className="rounded-md bg-[#F5F5F7] px-2 py-0.5 text-xs font-medium text-[#6E6E73] dark:bg-[#23262B]">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-96 overflow-y-auto p-2 text-sm">
            <Command.Empty className="py-8 text-center text-sm text-[#6E6E73]">
              No matching records found.
            </Command.Empty>

            <Command.Group
              heading="Shipments"
              className="px-3 py-1.5 text-xs font-semibold text-[#6E6E73]"
            >
              {matchedShipments.map((sh) => (
                <Command.Item
                  key={sh.id}
                  onSelect={() => navigate(`/admin/shipments/${sh.id}`)}
                  className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm text-[#1D1D1F] hover:bg-[#F5F5F7] aria-selected:bg-[#F5F5F7] dark:text-[#F5F5F7] dark:hover:bg-[#23262B]"
                >
                  <div className="flex items-center gap-2.5">
                    <Package className="h-4 w-4 text-[#0071E3] dark:text-[#409CFF]" />
                    <span className="font-semibold">{sh.trackingId}</span>
                    <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                      {sh.pickupLocation.city} → {sh.deliveryLocation.city}
                    </span>
                  </div>
                </Command.Item>
              ))}
            </Command.Group>

            {matchedDrivers.length > 0 && (
              <Command.Group
                heading="Drivers"
                className="mt-1 px-3 py-1.5 text-xs font-semibold text-[#6E6E73]"
              >
                {matchedDrivers.map((d) => (
                  <Command.Item
                    key={d.id}
                    onSelect={() => navigate(`/admin/drivers/${d.id}`)}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm hover:bg-[#F5F5F7] dark:hover:bg-[#23262B]"
                  >
                    <span>{d.fullName}</span>
                    <span className="text-xs text-[#6E6E73]">{d.preferredLanguage}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {matchedVehicles.length > 0 && (
              <Command.Group
                heading="Vehicles"
                className="mt-1 px-3 py-1.5 text-xs font-semibold text-[#6E6E73]"
              >
                {matchedVehicles.map((v) => (
                  <Command.Item
                    key={v.id}
                    onSelect={() => navigate(`/admin/vehicles/${v.id}`)}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm hover:bg-[#F5F5F7] dark:hover:bg-[#23262B]"
                  >
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-[#6E6E73]" />
                      <span>{v.registrationNumber}</span>
                    </div>
                    <span className="text-xs text-[#6E6E73]">{v.vehicleType}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            <Command.Group
              heading="Pages"
              className="mt-1 px-3 py-1.5 text-xs font-semibold text-[#6E6E73]"
            >
              {quickRoutes
                .filter((r) =>
                  query.trim()
                    ? r.label.toLowerCase().includes(query.toLowerCase())
                    : true
                )
                .map((r) => {
                  const Icon = r.icon;
                  return (
                    <Command.Item
                      key={r.href}
                      onSelect={() => navigate(r.href)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-[#F5F5F7] dark:hover:bg-[#23262B]"
                    >
                      <Icon className="h-4 w-4 text-[#6E6E73]" />
                      <span>{r.label}</span>
                    </Command.Item>
                  );
                })}
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
