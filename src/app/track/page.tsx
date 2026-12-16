"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#101114]">
      <PublicHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-12">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Track Your Parcel</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#6E6E73]" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Enter your tracking ID or order ID"
                  className="pl-10"
                />
              </div>
              <Button type="submit" variant="primary">
                Track Shipment <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </CardContent>
        </Card>

        {mounted && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sample Shipments</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {shipments.slice(0, 6).map((sh) => (
                <Link
                  key={sh.id}
                  href={`/track/${sh.trackingId}`}
                  className="flex items-center justify-between rounded-xl bg-[#F5F5F7] p-3.5 text-sm transition hover:bg-[#E5E5EA]/60 dark:bg-[#23262B]"
                >
                  <div>
                    <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {sh.trackingId}
                    </p>
                    <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                      {sh.pickupLocation.city} → {sh.deliveryLocation.city}
                    </p>
                  </div>
                  <ShipmentStatusBadge status={sh.status} />
                </Link>
              ))}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
