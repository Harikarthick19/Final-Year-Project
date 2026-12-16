"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  PhoneCall,
  Plus,
  Search,
  Settings,
  Sun,
  Truck,
  Users,
  X,
} from "lucide-react";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { useTheme } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/button";
import { SimulationBadge } from "@/components/ui/status-badge";
import { BRAND_CONFIG } from "@/config/brand";
import { useMounted } from "@/hooks/useMounted";
import { cn } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefixes: string[];
  badgeCount?: number;
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mounted = useMounted();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const session = useLogisticsStore((s) => s.session);
  const logout = useLogisticsStore((s) => s.logout);
  const setCommandPaletteOpen = useLogisticsStore((s) => s.setCommandPaletteOpen);
  const integrationMode = useLogisticsStore((s) => s.integrationMode);
  const challenges = useLogisticsStore((s) => s.challenges);

  const pendingVerifications = challenges.filter(
    (c) => c.status === "PENDING"
  ).length;

  React.useEffect(() => {
    if (!session?.authenticated) {
      router.replace("/login");
    }
  }, [session, router]);

  // Exactly 5 primary navigation items as specified
  const primaryNav: NavItem[] = [
    {
      label: "Overview",
      href: "/admin/dashboard",
      icon: LayoutDashboard,
      matchPrefixes: ["/admin/dashboard", "/admin/analytics", "/admin/reports"],
    },
    {
      label: "Shipments",
      href: "/admin/shipments",
      icon: Package,
      matchPrefixes: ["/admin/shipments", "/admin/warehouses"],
    },
    {
      label: "Live Tracking",
      href: "/admin/live-tracking",
      icon: MapPin,
      matchPrefixes: ["/admin/live-tracking", "/admin/delays", "/admin/notifications"],
    },
    {
      label: "Drivers & Vehicles",
      href: "/admin/drivers",
      icon: Users,
      matchPrefixes: ["/admin/drivers", "/admin/vehicles", "/admin/assignments"],
    },
    {
      label: "Verification",
      href: "/admin/voice-verification",
      icon: PhoneCall,
      matchPrefixes: ["/admin/voice-verification"],
      badgeCount: pendingVerifications,
    },
  ];

  const isNavActive = (item: NavItem) =>
    item.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
    );

  if (!session?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] dark:bg-[#101114]">
        <div className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
          Opening sign in...
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F5F5F7] dark:bg-[#101114]">
      <CommandPalette />

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Calm 232px Collapsible Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#E5E5EA] bg-white transition-all duration-200 dark:border-[#2A2D34] dark:bg-[#1A1C20] lg:sticky lg:top-0 lg:h-screen",
          collapsed ? "w-[74px]" : "w-[232px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between px-4">
          <Link
            href="/admin/dashboard"
            className="flex items-center gap-2.5 overflow-hidden"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1D1D1F] text-white dark:bg-[#409CFF] dark:text-[#101114]">
              <Truck className="h-4.5 w-4.5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {BRAND_CONFIG.productName}
                </p>
                <p className="truncate text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Dispatch
                </p>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#6E6E73] hover:bg-[#F5F5F7] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden rounded-lg p-1.5 text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-[#23262B] lg:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* 5 Primary Navigation Items */}
        <nav className="flex-1 space-y-1 px-3 py-3" aria-label="Main navigation">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#0071E3]/10 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]"
                    : "text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-[#23262B] dark:hover:text-[#F5F5F7]"
                )}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed &&
                  item.badgeCount !== undefined &&
                  item.badgeCount > 0 && (
                    <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-[#D97706] dark:bg-amber-500/20 dark:text-[#FBBF24]">
                      {item.badgeCount}
                    </span>
                  )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Navigation: Settings, Help, Customer Portal, User Profile */}
        <div className="space-y-1 border-t border-[#E5E5EA] px-3 py-3 dark:border-[#2A2D34]">
          <Link
            href="/admin/settings"
            onClick={() => setMobileOpen(false)}
            title={collapsed ? "Settings" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              pathname === "/admin/settings" || pathname === "/admin/audit-logs"
                ? "bg-[#0071E3]/10 text-[#0071E3] dark:bg-[#409CFF]/15 dark:text-[#409CFF]"
                : "text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-[#23262B]"
            )}
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Settings</span>}
          </Link>

          <Link
            href="/help"
            onClick={() => setMobileOpen(false)}
            title={collapsed ? "Help" : undefined}
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#6E6E73] transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-[#23262B]"
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Help</span>}
          </Link>

          <Link
            href="/track"
            target="_blank"
            title={collapsed ? "Customer Portal" : undefined}
            className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium text-[#6E6E73] transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:bg-[#23262B]"
          >
            <span className="flex items-center gap-3 truncate">
              <ExternalLink className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Customer Portal</span>}
            </span>
          </Link>

          <div className="mt-2 flex items-center justify-between rounded-xl bg-[#F5F5F7] px-3 py-2.5 dark:bg-[#23262B]">
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {session.name}
                </p>
                <p className="truncate text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  {session.role.replace(/_/g, " ").toLowerCase()}
                </p>
              </div>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              title="Sign Out"
              aria-label="Sign Out"
              className="shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E5E5EA] bg-[#F5F5F7]/90 px-4 backdrop-blur-md dark:border-[#2A2D34] dark:bg-[#101114]/90 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-[#1D1D1F] hover:bg-white dark:text-[#F5F5F7] dark:hover:bg-[#1A1C20] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="flex h-10 items-center gap-2.5 rounded-xl border border-[#E5E5EA] bg-white px-3.5 text-sm text-[#6E6E73] transition hover:border-[#0071E3]/40 dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#A1A1AA] sm:w-72"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden truncate sm:inline">Search shipments, drivers...</span>
              <kbd className="ml-auto hidden rounded-md bg-[#F5F5F7] px-1.5 py-0.5 text-xs font-medium text-[#6E6E73] dark:bg-[#23262B] dark:text-[#A1A1AA] md:inline">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {integrationMode === "simulation" && (
              <Link href="/admin/settings" title="Manage Demo Environment">
                <SimulationBadge label="Demo Mode" />
              </Link>
            )}

            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              title="Switch theme"
            >
              {mounted && theme === "dark" ? (
                <Sun className="h-4 w-4 text-[#FBBF24]" />
              ) : (
                <Moon className="h-4 w-4 text-[#1D1D1F] dark:text-[#F5F5F7]" />
              )}
            </Button>

            <Link href="/admin/shipments/create">
              <Button variant="primary" size="sm" className="h-10 px-4">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New Shipment</span>
              </Button>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
