# Sarbajira LogiCore — Enterprise Warehouse Shipment Tracking & Logistics Platform

**Organization:** Sarbajira Software Systems  
**Category:** Enterprise Logistics SaaS  
**Stack:** Next.js App Router, React 19, TypeScript (strict), Tailwind CSS, Radix UI, Zustand, TanStack Query, React Hook Form + Zod, Recharts, Leaflet (with Google Maps & Apple MapKit JS adapter abstraction), Framer Motion, GSAP, Vitest.

> **Product Name Note:** *Sarbajira LogiCore* is a configurable temporary product name controlled via `NEXT_PUBLIC_PRODUCT_NAME` in `.env.local` until official branding is approved.

---

## Core Capabilities

1. **Company Operations Control Centre (`/admin/dashboard`)**
   - 8 dynamically computed KPIs (Total, Active, Delivered, Delayed Shipments; Available Drivers; Active Vehicles; Pending OTP Verifications; Delivery Success Rate).
   - Interactive central corridor map with status filters, clustering, search, fullscreen, recenter, and provider selector (`OpenStreetMap`, `Google Maps Adapter`, `Apple MapKit JS Adapter`).
   - Adjustable deterministic GPS simulation (`1x`, `2x`, `5x`, pause/resume) synced in real time with the public customer portal.

2. **Three Distinct Role-Appropriate Interfaces**
   - **Company Admin Portal (`/admin/*`):** Full operational control across shipments, drivers, vehicles, warehouses, assignments, AI voice verification, notifications, delay detection, analytics, reports, audit logs, and settings.
   - **Customer Tracking Portal (`/`, `/track`, `/track/[trackingId]`, `/help`):** Clean public tracking interface with visual milestone timeline, customer-safe map, revised delay ETAs, and privacy masking (driver phone numbers, OTPs, and licence credentials are never exposed).
   - **Driver Mobile-First Interface (`/driver/verify/[token]`, `/driver/tracking/[token]`, `/driver/assignment/[token]`):** Lightweight mobile links sent via simulated SMS for OTP pickup confirmation and consent-based browser Geolocation API GPS sharing.

3. **AI Multilingual Voice & OTP Verification (`/admin/voice-verification`)**
   - Supports **English, Tamil, Hindi, Telugu, Malayalam, and Kannada** voice call prompts and SMS verification links.
   - Enforces OTP expiration, attempt limits, resend cooldowns, and explicit parcel pickup confirmation (call completion alone never confirms pickup).

4. **Driver Reassignment Without Shipment Disruption**
   - Replace an active driver mid-corridor while keeping the **Shipment ID, Customer Tracking ID, Vehicle, and historical event trail** intact.
   - Enforces an explicit `DRIVER_REPLACEMENT_PENDING` handover state until the replacement driver completes OTP verification, at which point the previous driver's tracking authorization is revoked.

---

## Getting Started

### Prerequisites
- Node.js `>= 20`
- npm `>= 10`

### Installation & Local Development
```bash
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the **Customer Tracking Portal**, or [http://localhost:3000/admin/dashboard](http://localhost:3000/admin/dashboard) for the **Company Operations Control Centre**.

### Quality & Production Verification Commands
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

---

## Mandatory End-to-End Demo Walkthrough

1. Visit `/login` (or `/admin/dashboard` directly in demo session) and review KPIs & live Tamil Nadu corridor map.
2. Open `/admin/shipments/create`, choose an origin warehouse (`Chennai`, `Coimbatore`, or `Madurai`), assign an available driver and vehicle, and create the shipment.
3. On the shipment detail page (`/admin/shipments/[id]`), inspect the simulated multilingual **AI Voice Call script** and **Demo Simulation OTP**.
4. Click **Open Driver Verify** (`/driver/verify/[token]`), enter the OTP, confirm parcel pickup, and proceed to `/driver/tracking/[token]` to grant consent-based GPS location sharing.
5. Open `/track/[trackingId]` in another tab to view the synchronized customer tracking timeline and privacy-safe map.
6. Back in `/admin/shipments/[id]`, trigger **Simulate Delay** to see a revised ETA and customer delay SMS logged in `/admin/notifications`.
7. Click **Replace Driver**, select an eligible replacement driver, and complete handover verification — confirming the Tracking ID and Vehicle remain unchanged while the previous driver's link is revoked.
8. Click **Mark Delivered** to release driver & vehicle back to the pool, stop location collection, and update `/admin/analytics`.

---

## Additional Documentation
- [Architecture Overview](./docs/ARCHITECTURE.md)
- [Backend API Integration Contract](./docs/API_INTEGRATION_CONTRACT.md)
