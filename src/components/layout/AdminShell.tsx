"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BrainCircuit,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  PhoneCall,
  Search,
  Settings,
  Shield,
  Sun,
  Truck,
  Users,
  X,
} from "lucide-react";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
import { VoiceConnectAdminProvider } from "@/hooks/useVoiceConnectAdmin";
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
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [pendingNav, setPendingNav] = React.useState<{
    href: string;
    fromPathname: string;
  } | null>(null);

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
      label: "Drivers",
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
    {
      label: "AI Intelligence",
      href: "/admin/ai",
      icon: BrainCircuit,
      matchPrefixes: ["/admin/ai"],
    },
    {
      label: "Team",
      href: "/admin/team",
      icon: Shield,
      matchPrefixes: ["/admin/team"],
    },
  ];

  const activePath =
    pendingNav && pendingNav.fromPathname === pathname
      ? pendingNav.href
      : pathname;

  const isNavActive = (item: NavItem) =>
    item.matchPrefixes.some(
      (prefix) => activePath === prefix || activePath.startsWith(prefix + "/")
    );

  if (!session?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070B13]">
        <div className="text-sm text-slate-400">Opening sign in...</div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden">
      <SpatialBackdrop />
      <CommandPalette />

      {/* Top Floating 3D Command Navigation Deck */}
      <div className="sticky top-0 z-[1050] px-3 pt-3 sm:px-6">
        <header className="mx-auto flex h-15 max-w-[1460px] items-center justify-between gap-2 rounded-2xl border border-white/80 bg-white/92 px-3 shadow-[0_14px_36px_-14px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md dark:border-white/12 dark:bg-[#0B101D]/92 dark:shadow-[0_18px_44px_-16px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.08)] sm:px-4 xl:gap-3 xl:px-5">
          {/* Left: 3D Emblem + Brand */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-xl p-2 text-[#0F172A] transition-transform duration-75 hover:bg-slate-200/60 active:scale-95 dark:text-white dark:hover:bg-white/10 lg:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <Link
              href="/admin/dashboard"
              onClick={() => setPendingNav({ href: "/admin/dashboard", fromPathname: pathname })}
              className="group flex items-center gap-2.5 active:scale-[0.98]"
            >
              <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] text-white shadow-[0_6px_16px_-4px_rgba(14,165,233,0.65)] transition-transform duration-150 group-hover:scale-105">
                <Truck className="h-4.5 w-4.5" />
              </div>
              <div className="hidden sm:block">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold tracking-tight text-[#0F172A] dark:text-white">
                    {BRAND_CONFIG.productName}
                  </span>
                  <span className="relative flex h-2 w-2">
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                </div>
                <p className="hidden text-[10px] font-medium tracking-wider text-[#526075] uppercase dark:text-sky-300/75 xl:block">
                  Control Centre
                </p>
              </div>
            </Link>
          </div>

          {/* Center: Instant-Response Pill Navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden min-w-0 items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 shadow-inner [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-white/10 dark:bg-white/[0.04] lg:flex"
          >
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch
                  onPointerDown={() => {
                    if (item.href !== pathname) {
                      setPendingNav({ href: item.href, fromPathname: pathname });
                    }
                  }}
                  onClick={() => {
                    if (item.href !== pathname) {
                      setPendingNav({ href: item.href, fromPathname: pathname });
                    }
                  }}
                  className={cn(
                    "relative flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-[color,background-color,transform] duration-75 active:scale-[0.97] xl:gap-2 xl:px-3.5 xl:py-2 xl:text-sm",
                    active
                      ? "bg-gradient-to-r from-[#0071E3] via-[#0EA5E9] to-[#0284C7] text-white shadow-[0_6px_16px_-4px_rgba(14,165,233,0.65),inset_0_1px_0_rgba(255,255,255,0.3)]"
                      : "text-[#526075] hover:bg-white/60 hover:text-[#0F172A] dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.badgeCount !== undefined && item.badgeCount > 0 && (
                    <span
                      className={cn(
                        "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                        active
                          ? "bg-white/25 text-white"
                          : "bg-amber-500/20 text-[#D97706] dark:text-[#FBBF24]"
                      )}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Command Spotlight, Quick Tools & Primary CTA */}
          <div className="flex shrink-0 items-center gap-1.5 xl:gap-2">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="flex h-9 items-center gap-2 rounded-xl border border-slate-200/80 bg-white/85 px-3 text-xs text-[#526075] transition hover:-translate-y-0.5 hover:border-[#0071E3]/40 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:border-sky-400/40"
              title="Command Palette (⌘K)"
            >
              <Search className="h-3.5 w-3.5 text-[#0071E3] dark:text-[#38BDF8]" />
              <span className="hidden xl:inline">Search</span>
              <kbd className="hidden rounded border border-slate-200/80 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold dark:border-white/10 dark:bg-white/10 sm:inline">
                ⌘K
              </kbd>
            </button>

            {integrationMode === "simulation" && (
              <Link
                href="/admin/settings"
                title="Manage Demo Environment"
                className="hidden md:inline-flex"
              >
                <SimulationBadge label="Demo" />
              </Link>
            )}

            <Link
              href="/admin/settings"
              title="Settings"
              className={cn(
                "hidden h-9 w-9 items-center justify-center rounded-xl border transition hover:-translate-y-0.5 sm:inline-flex",
                pathname === "/admin/settings" || pathname === "/admin/audit-logs"
                  ? "border-[#0071E3]/50 bg-[#0071E3]/15 text-[#0071E3] dark:border-sky-400/50 dark:text-[#38BDF8]"
                  : "border-slate-200/80 bg-white/80 text-[#526075] dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-300"
              )}
            >
              <Settings className="h-4 w-4" />
            </Link>

            <Link
              href="/track"
              target="_blank"
              title="Customer Portal"
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-[#526075] transition hover:-translate-y-0.5 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-300 xl:inline-flex"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>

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
                <Moon className="h-4 w-4 text-[#0F172A] dark:text-white" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              title={`Sign out (${session.name})`}
              aria-label="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <div className="mx-auto mt-2 max-w-[1460px] rounded-2xl border border-white/80 bg-white/95 p-3 shadow-2xl backdrop-blur-md dark:border-white/12 dark:bg-[#0B101D]/96 lg:hidden">
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {primaryNav.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    onClick={() => {
                      setPendingNav({ href: item.href, fromPathname: pathname });
                      setMobileOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-75 active:scale-[0.98]",
                      active
                        ? "bg-gradient-to-r from-[#0071E3] to-[#0EA5E9] text-white"
                        : "text-[#526075] hover:bg-slate-200/50 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.badgeCount !== undefined && item.badgeCount > 0 && (
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold">
                        {item.badgeCount}
                      </span>
                    )}
                  </Link>
                );
              })}
              <Link
                href="/admin/settings"
                prefetch
                onClick={() => {
                  setPendingNav({ href: "/admin/settings", fromPathname: pathname });
                  setMobileOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#526075] transition-colors duration-75 hover:bg-slate-200/50 dark:text-slate-300 dark:hover:bg-white/[0.06]"
              >
                <Settings className="h-4 w-4" /> Settings
              </Link>
              <Link
                href="/help"
                prefetch
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#526075] transition-colors duration-75 hover:bg-slate-200/50 dark:text-slate-300 dark:hover:bg-white/[0.06]"
              >
                <HelpCircle className="h-4 w-4" /> Help
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Main Content (non-blocking instant route switch) */}
      <main className="mx-auto w-full max-w-[1460px] flex-1 px-3 py-6 sm:px-6">
        <VoiceConnectAdminProvider>{children}</VoiceConnectAdminProvider>
      </main>
    </div>
  );
}
