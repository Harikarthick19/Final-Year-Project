"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Search } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMounted } from "@/hooks/useMounted";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function CustomerHomePage() {
  const mounted = useMounted();
  const router = useRouter();
  const shipments = useLogisticsStore((s) => s.shipments);
  const [query, setQuery] = React.useState("");

  const sampleTransit = shipments.find((s) => s.status === "IN_TRANSIT");
  const sampleDelayed = shipments.find((s) => s.status === "DELAYED");
  const sampleDelivered = shipments.find((s) => s.status === "DELIVERED");

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F5F7] dark:bg-[#101114]">
      <PublicHeader />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="w-full space-y-6"
        >
          <h1 className="font-display text-4xl font-bold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-5xl">
            Your shipment. Always in sight.
          </h1>

          <p className="mx-auto max-w-xl text-base text-[#6E6E73] dark:text-[#A1A1AA] sm:text-lg">
            Track your parcel from the warehouse to your doorstep.
          </p>

          <form
            onSubmit={handleTrack}
            className="mx-auto mt-8 flex max-w-xl flex-col gap-3 rounded-2xl border border-[#E5E5EA] bg-white p-2.5 shadow-sm dark:border-[#2A2D34] dark:bg-[#1A1C20] sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="absolute left-4 top-3.5 h-5 w-5 text-[#6E6E73]" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter your tracking ID or order ID"
                className="h-12 border-0 bg-transparent pl-11 text-base shadow-none focus-visible:ring-0"
                aria-label="Tracking ID or order ID"
              />
            </div>
            <Button type="submit" variant="primary" size="lg" className="h-12 px-6">
              Track Shipment <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          {mounted && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              <span>Try an active shipment:</span>
              {sampleTransit && (
                <Link
                  href={`/track/${sampleTransit.trackingId}`}
                  className="rounded-full border border-[#E5E5EA] bg-white px-3 py-1 font-medium text-[#0071E3] hover:bg-[#F5F5F7] dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#409CFF]"
                >
                  {sampleTransit.trackingId}
                </Link>
              )}
              {sampleDelayed && (
                <Link
                  href={`/track/${sampleDelayed.trackingId}`}
                  className="rounded-full border border-[#E5E5EA] bg-white px-3 py-1 font-medium text-[#D97706] hover:bg-[#F5F5F7] dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#FBBF24]"
                >
                  {sampleDelayed.trackingId}
                </Link>
              )}
              {sampleDelivered && (
                <Link
                  href={`/track/${sampleDelivered.trackingId}`}
                  className="rounded-full border border-[#E5E5EA] bg-white px-3 py-1 font-medium text-[#16865C] hover:bg-[#F5F5F7] dark:border-[#2A2D34] dark:bg-[#1A1C20] dark:text-[#34D399]"
                >
                  {sampleDelivered.trackingId}
                </Link>
              )}
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
}
