"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Search } from "lucide-react";
import { AuthBackgroundVideo } from "@/components/auth/AuthBackgroundVideo";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { ShipmentStatusBadge } from "@/components/ui/status-badge";
import { useMounted } from "@/hooks/useMounted";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function TrackLookupPage() {
  const mounted = useMounted();
  const router = useRouter();
  const shipments = useLogisticsStore((s) => s.shipments);
  const [query, setQuery] = React.useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    router.push(`/track/${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden text-white">
      <AuthBackgroundVideo variant="customer" />
      <PublicHeader variant="overlay" />

      <main className="relative z-10 mx-auto max-w-3xl space-y-6 px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="rounded-3xl border border-white/20 bg-slate-950/65 p-6 shadow-2xl backdrop-blur-2xl"
        >
          <h1 className="font-display text-2xl font-bold text-white">
            Track Your Parcel
          </h1>
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-sky-300" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter tracking ID or order ID"
                className="h-11 w-full rounded-full border border-white/15 bg-white/10 pr-4 pl-10 text-sm text-white placeholder:text-slate-300/80 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0071E3] to-[#38BDF8] px-6 text-sm font-semibold text-white shadow-lg transition hover:scale-[1.02]"
            >
              Track <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </motion.div>

        {mounted && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="rounded-3xl border border-white/15 bg-slate-950/60 p-6 shadow-2xl backdrop-blur-2xl"
          >
            <h2 className="font-display text-base font-semibold text-white">
              Sample Shipments
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {shipments.slice(0, 6).map((sh) => (
                <Link
                  key={sh.id}
                  href={`/track/${sh.trackingId}`}
                  className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/[0.08] p-3.5 transition hover:border-sky-300/45 hover:bg-white/[0.15]"
                >
                  <div>
                    <p className="font-mono text-sm font-semibold text-white">
                      {sh.trackingId}
                    </p>
                    <p className="text-xs text-slate-300">
                      {sh.pickupLocation.city} → {sh.deliveryLocation.city}
                    </p>
                  </div>
                  <ShipmentStatusBadge status={sh.status} />
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}
