import Link from "next/link";
import { HelpCircle, Phone, ShieldCheck, Truck } from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BRAND_CONFIG } from "@/config/brand";

export default function HelpPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090E1A]">
      <PublicHeader />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-12">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101828] dark:text-white">
            Tracking & Verification Help Centre
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Guidance for customers tracking warehouse shipments and fleet drivers completing OTP pickup checks.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <HelpCircle className="h-4 w-4 text-[#2563EB]" />
                Finding Your Tracking ID
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#64748B]">
              <p>
                Tracking IDs follow the format <span className="font-mono font-semibold text-[#101828] dark:text-white">SHP-2026-XXXXXX</span> and are sent via SMS when your order is registered at our warehouse.
              </p>
              <p>
                You can also search using your Order ID (e.g., <span className="font-mono">ORD-TN-84001</span>).
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                Driver Reassignment & Continuity
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#64748B]">
              <p>
                If a driver changes mid-route, your Tracking ID and delivery vehicle remain unchanged. The replacement driver completes a fresh multilingual OTP check before GPS telemetry resumes.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="h-4 w-4 text-[#2563EB]" />
                Driver GPS Consent
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#64748B]">
              <p>
                Drivers only share coordinates through their secure assignment link after explicit permission, and collection ends automatically when the parcel is marked delivered.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Phone className="h-4 w-4 text-[#2563EB]" />
                Dispatch Support Desk
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#64748B]">
              <p>Email: {BRAND_CONFIG.supportEmail}</p>
              <p>Phone: {BRAND_CONFIG.supportPhone}</p>
              <Link href="/track" className="inline-block font-semibold text-[#2563EB] hover:underline">
                Return to Tracking Portal →
              </Link>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
