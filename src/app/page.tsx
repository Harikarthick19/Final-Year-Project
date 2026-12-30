"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Search } from "lucide-react";
import { AuthBackgroundVideo } from "@/components/auth/AuthBackgroundVideo";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { ParcelCube3D } from "@/components/ui/parcel-cube-3d";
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
    <div className="relative flex min-h-screen flex-col overflow-x-hidden text-white">
      <AuthBackgroundVideo variant="customer" />
      <PublicHeader variant="overlay" />

      <main className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-12 text-center">
        {/* Interactive 3D Isometric Glass Parcel Cube */}
        <motion.div
          initial={{ scale: 0.92, y: 6 }}
          animate={{ scale: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <ParcelCube3D />
        </motion.div>

        <motion.div
          initial={{ y: 10 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="mt-2 space-y-2.5"
        >
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)] sm:text-5xl">
            Track your{" "}
            <span className="bg-gradient-to-r from-sky-300 via-white to-cyan-200 bg-clip-text text-transparent">
              parcel.
            </span>
          </h1>
          <p className="text-sm text-slate-200/90 sm:text-base">
            Enter your tracking ID or order number for live delivery updates.
          </p>
        </motion.div>

        {/* Minimal Floating 3D Capsule Search Bar */}
        <motion.form
          onSubmit={handleTrack}
          initial={{ y: 12 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="group relative mt-8 w-full"
        >
          {/* Ambient 3D floor reflection */}
          <div
            aria-hidden="true"
            className="absolute -bottom-3 left-1/2 h-6 w-4/5 -translate-x-1/2 rounded-full bg-sky-400/25 blur-xl transition-opacity duration-300 group-focus-within:opacity-100"
          />

          <div className="relative flex flex-col gap-2 rounded-3xl border border-white/25 bg-slate-950/60 p-2 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.65)] backdrop-blur-2xl transition-all duration-300 focus-within:border-sky-300/60 sm:flex-row sm:items-center sm:rounded-full">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-3.5 h-4.5 w-4.5 text-sky-300" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter tracking ID or order ID"
                aria-label="Tracking ID or order ID"
                className="h-11 w-full rounded-full bg-transparent pr-4 pl-11 text-sm text-white placeholder:text-slate-300/75 focus:outline-none sm:text-base"
              />
            </div>
            <button
              type="submit"
              className="relative flex h-11 shrink-0 items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[#0071E3] via-[#0EA5E9] to-[#38BDF8] px-6 text-sm font-semibold text-white shadow-[0_10px_28px_-6px_rgba(14,165,233,0.8)] transition-transform duration-200 hover:scale-[1.02] active:scale-[0.99]"
            >
              <span
                aria-hidden="true"
                className="animate-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />
              <span>Track</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </motion.form>

        {/* Quiet Quick-Try Sample Links */}
        {mounted && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.28 }}
            className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300"
          >
            <span className="text-slate-400">Try:</span>
            {[sampleTransit, sampleDelayed, sampleDelivered]
              .filter(Boolean)
              .map((sh) => (
                <Link
                  key={sh!.id}
                  href={`/track/${sh!.trackingId}`}
                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-[11px] text-white backdrop-blur-md transition hover:border-sky-300/50 hover:bg-white/20"
                >
                  {sh!.trackingId}
                </Link>
              ))}
          </motion.div>
        )}
      </main>
    </div>
  );
}
