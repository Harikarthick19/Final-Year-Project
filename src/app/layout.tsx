import type { Metadata } from "next";
import { AppProviders } from "@/components/providers/AppProviders";
import { Toaster } from "@/components/ui/toaster";
import { BRAND_CONFIG } from "@/config/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: `${BRAND_CONFIG.productName} | ${BRAND_CONFIG.shortTagline}`,
  description:
    "LogiCore — Intelligent Logistics and Shipment Tracking Platform with real-time driver verification, telemetry, and customer parcel tracking.",
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: `${BRAND_CONFIG.productName} | ${BRAND_CONFIG.shortTagline}`,
    description:
      "Intelligent Logistics and Shipment Tracking Platform with browser-based driver calling, multilingual verification, and live telemetry.",
    siteName: BRAND_CONFIG.productName,
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased"
        style={
          {
            "--font-inter": '"Inter"',
            "--font-manrope": '"Manrope"',
          } as React.CSSProperties
        }
      >
        <AppProviders>
          {children}
          <Toaster />
        </AppProviders>
      </body>
    </html>
  );
}
