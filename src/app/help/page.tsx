import Link from "next/link";
import { HelpCircle, Phone, ShieldCheck, Truck } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BRAND_CONFIG } from "@/config/brand";

export default function HelpPage() {
  return (
    <div className="relative min-h-screen">
      <SpatialBackdrop />
      <PublicHeader />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-12">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] dark:text-white">
            Tracking & Verification Help Centre
          </h1>
          <p className="mt-1 text-xs text-[#526075] dark:text-[#94A3B8]">
            Guidance for customers tracking warehouse shipments and fleet drivers completing OTP pickup checks.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Card className="hover:-translate-y-0.5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <HelpCircle className="h-4 w-4 text-[#0071E3] dark:text-[#38BDF8]" />
                Finding Your Tracking ID
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#526075] dark:text-[#94A3B8]">
              <p>
                Tracking IDs follow the format{" "}
                <span className="font-mono font-semibold text-[#0F172A] dark:text-white">
                  SHP-2026-XXXXXX
                </span>{" "}
                and are sent via SMS when your order is registered at our warehouse.
              </p>
              <p>
                You can also search using your Order ID (e.g.,{" "}
                <span className="font-mono">ORD-TN-84001</span>).
              </p>
            </CardContent>
          </Card>

          <Card className="hover:-translate-y-0.5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-[#16865C] dark:text-[#34D399]" />
                Driver Reassignment & Continuity
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#526075] dark:text-[#94A3B8]">
              <p>
                If a driver changes mid-route, your Tracking ID and delivery vehicle remain unchanged. The replacement driver completes a fresh multilingual OTP check before GPS telemetry resumes.
              </p>
            </CardContent>
          </Card>

          <Card className="hover:-translate-y-0.5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="h-4 w-4 text-[#0071E3] dark:text-[#38BDF8]" />
                Driver GPS Consent
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#526075] dark:text-[#94A3B8]">
              <p>
                Drivers only share coordinates through their secure assignment link after explicit permission, and collection ends automatically when the parcel is marked delivered.
              </p>
            </CardContent>
          </Card>

          <Card className="hover:-translate-y-0.5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Phone className="h-4 w-4 text-[#0071E3] dark:text-[#38BDF8]" />
                Dispatch Support Desk
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#526075] dark:text-[#94A3B8]">
              <p>Email: {BRAND_CONFIG.supportEmail}</p>
              <p>Phone: {BRAND_CONFIG.supportPhone}</p>
              <Link
                href="/track"
                className="inline-block font-semibold text-[#0071E3] hover:underline dark:text-[#38BDF8]"
              >
                Return to Tracking Portal →
              </Link>
            </CardContent>
          </Card>
        </div>

        <footer className="border-t border-slate-200/70 pt-6 text-center text-xs text-[#526075] dark:border-white/10 dark:text-[#94A3B8]">
          <p className="font-semibold text-[#0F172A] dark:text-white">
            {BRAND_CONFIG.productName} — {BRAND_CONFIG.shortTagline}
          </p>
          <p className="mt-1">
            {BRAND_CONFIG.academicProject} • {BRAND_CONFIG.institution} • Developed by {BRAND_CONFIG.developerName}
          </p>
        </footer>
      </main>
    </div>
  );
}
