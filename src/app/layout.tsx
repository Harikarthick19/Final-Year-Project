import type { Metadata } from "next";
import { AppProviders } from "@/components/providers/AppProviders";
import { Toaster } from "@/components/ui/toaster";
import { BRAND_CONFIG } from "@/config/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: `${BRAND_CONFIG.productName} | Warehouse Shipment Tracking`,
  description:
    "Warehouse shipment tracking, driver verification, live route updates, and customer parcel tracking by Sarbajira Software Systems.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased dark:bg-[#101114] dark:text-[#F5F5F7]"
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
