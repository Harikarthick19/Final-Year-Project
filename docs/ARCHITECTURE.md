# Architecture Documentation — Sarbajira LogiCore

## 1. Folder Structure
- `src/app/` — Next.js App Router pages partitioned into Public (`/`), Auth (`/login`, `/verify-otp`, `/forgot-password`), Admin (`/admin/*`), and Driver (`/driver/*`).
- `src/components/layout/` — `AdminShell` (collapsible sidebar, sticky header, breadcrumbs), `PublicHeader`, and `CommandPalette` (`⌘K`).
- `src/components/maps/` — `LogisticsMap` (Leaflet map engine) + `DynamicLogisticsMap` (`ssr: false` wrapper).
- `src/components/ui/` — Reusable accessible primitives built on Radix UI and Tailwind CSS.
- `src/adapters/` — External integration boundaries:
  - `apiContract.ts` — Strongly typed FastAPI REST contracts & `LogisticsApiAdapter` interface.
  - `mapProviderAdapter.ts` — Capability resolver for OpenStreetMap, Google Maps JS + Routes, and Apple MapKit JS.
  - `gpsSourceAdapter.ts` — Consent-based browser Geolocation API wrapper + interface for future vehicle telematics hardware / native mobile SDK.
- `src/services/` — Pure domain business logic:
  - `etaService.ts` — Rule-based Haversine corridor ETA calculator with ML-ready feature extraction.
  - `delayDetectionService.ts` — Deterministic rule-based delay detector (ETA overrun, stale GPS, stationary threshold, route deviation, dispatch slippage).
  - `analyticsService.ts` — Live KPI & operational analytics aggregation from centralized store data.
  - `voiceTemplates.ts` — Multilingual AI voice & SMS prompt builders (Tamil, English, Hindi, Telugu, Malayalam, Kannada).
- `src/stores/logisticsStore.ts` — Zustand store persisted to `localStorage` with cross-tab `storage` event synchronization.

## 2. Data Model Relationships
The **Shipment** is the central entity:
- A `Shipment` belongs to an `Organization` and originates from a `Warehouse`.
- `DriverAssignment` links a `Shipment`, `Driver`, and `Vehicle` with a revocable `trackingToken`.
- During **Driver Reassignment**, the `Shipment` ID, `trackingId`, `Vehicle`, and historical `ShipmentEvent` records remain untouched. A new `DriverAssignment` starts in `PENDING_HANDOVER` until its `VerificationChallenge` succeeds, which atomically activates the new assignment and sets the prior assignment to `REPLACED`.

## 3. Security & Privacy Design
- **No Plaintext Production OTPs:** `VerificationChallenge` stores `otpHash`. `demoHintOtp` is populated strictly when `integrationMode === "simulation"`.
- **Consent-Based GPS:** Browser Geolocation API is invoked only on explicit driver action, never covertly, and ceases when the assignment ends or is replaced.
- **Customer Privacy Isolation:** Public tracking routes render only corridor progress, origin/destination cities, and approximate location — omitting driver mobile numbers, OTPs, licence credentials, and internal warehouse codes.
