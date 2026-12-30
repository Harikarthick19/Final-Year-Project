"use client";

import * as React from "react";
import Link from "next/link";
import { Moon, Sun, Truck } from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/button";
import { BRAND_CONFIG } from "@/config/brand";
import { useMounted } from "@/hooks/useMounted";

interface PublicHeaderProps {
  variant?: "default" | "overlay";
}

export function PublicHeader({ variant = "default" }: PublicHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const mounted = useMounted();
  const isOverlay = variant === "overlay";

  return (
    <header
      className={
        isOverlay
          ? "sticky top-0 z-30 border-b border-white/15 bg-slate-950/65 text-white backdrop-blur-md"
          : "sticky top-0 z-30 border-b border-white/70 bg-white/90 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.1)] backdrop-blur-md dark:border-white/10 dark:bg-[#0B0F1A]/90"
      }
    >
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link href="/" prefetch className="group flex shrink-0 items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] text-white shadow-[0_6px_16px_-4px_rgba(14,165,233,0.65)] transition-transform duration-150 group-hover:scale-105">
            <Truck className="h-4.5 w-4.5" />
          </div>
          <span
            className={
              isOverlay
                ? "font-display text-base font-bold text-white"
                : "font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]"
            }
          >
            {BRAND_CONFIG.productName}
          </span>
        </Link>

        <nav className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <Link
            href="/track"
            prefetch
            className={
              isOverlay
                ? "rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-200 transition-colors duration-75 hover:bg-white/10 hover:text-white active:scale-[0.97] sm:px-3"
                : "rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#526075] transition-colors duration-75 hover:bg-slate-200/50 hover:text-[#0F172A] active:scale-[0.97] dark:text-[#94A3B8] dark:hover:bg-white/10 dark:hover:text-white sm:px-3"
            }
          >
            Track
          </Link>
          <Link
            href="/help"
            prefetch
            className={
              isOverlay
                ? "rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-200 transition-colors duration-75 hover:bg-white/10 hover:text-white active:scale-[0.97] sm:px-3"
                : "rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#526075] transition-colors duration-75 hover:bg-slate-200/50 hover:text-[#0F172A] active:scale-[0.97] dark:text-[#94A3B8] dark:hover:bg-white/10 dark:hover:text-white sm:px-3"
            }
          >
            Help
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className={isOverlay ? "hover:bg-white/10" : undefined}
          >
            {mounted && theme === "dark" ? (
              <Sun className="h-4 w-4 text-[#FBBF24]" />
            ) : (
              <Moon
                className={
                  isOverlay
                    ? "h-4 w-4 text-slate-200"
                    : "h-4 w-4 text-[#0F172A] dark:text-white"
                }
              />
            )}
          </Button>
          <Link href="/login" className="inline-flex">
            <Button
              variant="outline"
              size="sm"
              className={
                isOverlay
                  ? "border-white/25 bg-white/10 text-white backdrop-blur-md hover:border-white/40 hover:bg-white/20 hover:text-white"
                  : undefined
              }
            >
              Team Sign In
            </Button>
          </Link>
        </nav>
      </div>
    </header>
  );
}
