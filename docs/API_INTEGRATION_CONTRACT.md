# Backend API Integration Contract (Proposed)

Target Stack: **Python FastAPI + PostgreSQL + PostGIS + Redis + WebSockets**

Switching `NEXT_PUBLIC_INTEGRATION_MODE` from `simulation` to `api` delegates all operations through `LogisticsApiAdapter` (`src/adapters/apiContract.ts`) without UI changes.

## REST Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/shipments` | Register shipment, generate high-entropy `trackingId`, optionally allocate driver/vehicle |
| `GET` | `/api/shipments` | Paginated, filtered shipment listing |
| `GET` | `/api/shipments/{id}` | Detailed shipment, events, active assignment, and challenge metadata |
| `POST` | `/api/shipments/{id}/assign` | Allocate driver & vehicle and initiate voice + SMS OTP challenge |
| `POST` | `/api/shipments/{id}/reassign` | Initiate `PENDING_HANDOVER` replacement while preserving `trackingId` & `vehicleId` |
| `POST` | `/api/verification/request` | Trigger multilingual Exotel/Twilio voice call & SMS link |
| `POST` | `/api/verification/confirm` | Validate driver OTP + pickup confirmation server-side; activate assignment |
| `POST` | `/api/verification/resend` | Enforce cooldown & rate limits before issuing fresh OTP |
| `POST` | `/api/tracking/location` | Validate active `trackingToken` + store PostGIS point |
| `GET` | `/api/tracking/{trackingId}` | Rate-limited, privacy-sanitized customer tracking payload |
| `GET` | `/api/drivers` | List fleet drivers & availability |
| `GET` | `/api/vehicles` | List fleet vehicles & compliance status |
| `GET` | `/api/warehouses` | List warehouse hubs & dispatch stats |
| `GET` | `/api/notifications` | Customer & driver communication audit history |
| `GET` | `/api/analytics` | Aggregated operational KPIs & time-series trends |
| `GET` | `/api/audit-logs` | Security & RBAC audit log stream |
| `POST` | `/api/webhooks/voice` | Signature-validated Exotel/Twilio voice call status callback |
| `POST` | `/api/webhooks/sms` | Signature-validated SMS delivery status callback |

## WebSocket Channel
- `wss://.../ws/shipments/{shipmentId}` (authenticated admin) and `wss://.../ws/track/{trackingId}` (public sanitized coordinates & ETA updates).
