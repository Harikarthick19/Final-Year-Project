"use client";

import * as React from "react";
import Link from "next/link";
import { Moon, Sun, Truck } from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/button";
import { BRAND_CONFIG } from "@/config/brand";
import { useMounted } from "@/hooks/useMounted";

export function PublicHeader() {
  const { theme, toggleTheme } = useTheme();
  const mounted = useMounted();

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E5EA] bg-white/85 backdrop-blur-md dark:border-[#2A2D34] dark:bg-[#101114]/85">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D1D1F] text-white dark:bg-[#409CFF] dark:text-[#101114]">
            <Truck className="h-4.5 w-4.5" />
          </div>
          <span className="font-display text-base font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {BRAND_CONFIG.productName}
          </span>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/track"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7]"
          >
            Track
          </Link>
          <Link
            href="/help"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F7]"
          >
            Help
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Toggle theme"
          >
            {mounted && theme === "dark" ? (
              <Sun className="h-4 w-4 text-[#FBBF24]" />
            ) : (
              <Moon className="h-4 w-4 text-[#1D1D1F] dark:text-[#F5F5F7]" />
            )}
          </Button>
          <Link href="/admin/dashboard" className="hidden sm:inline-flex">
            <Button variant="outline" size="sm">
              Team Sign In
            </Button>
          </Link>
        </nav>
      </div>
    </header>
  );
}
