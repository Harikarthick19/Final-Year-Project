# 01 — Problem Identification, Thrust Alignment, Objectives & Research Gap

## 1. Abstract
Road freight dispatch across regional corridors (such as Tamil Nadu's Chennai, Coimbatore, Tiruchirappalli, Madurai, Salem, and Hosur hubs) experiences frequent **intermittent GPS signal loss** caused by cellular dead zones, locked driver smartphones, browser background throttling, and mid-corridor driver handovers. Rule-based tracking systems commonly conflate **stale GPS signals** with **physical delivery lateness**, flooding dispatchers and customers with false delay alerts while masking genuinely delayed shipments whose GPS remains active.  

**LogiCore** investigates whether separating *tracking health* from *delivery risk* and conditioning calibrated gradient-boosted models (`XGBoost`) on GPS freshness, last usable speed, observed stops, and prior training-only corridor statistics reduces false late-delivery alerts at comparable or higher recall while maintaining accurate remaining-time (ETA) predictions. Alongside the ML study, LogiCore implements a production-style multi-tenant RBAC architecture and an accessible driver pickup workflow supporting non-speaking, deaf/hard-of-hearing, feature-phone, and phone-free drivers.

---

## 2. Problem Identification (10%)
1. **Conflation of Signal Loss with Lateness:** In the baseline system (`src/services/delayDetectionService.ts`), any active shipment without a GPS fix for `> 15` minutes automatically triggers `STALE_GPS_SIGNAL` with a `45`-minute ETA penalty. In our 50,000-trip evaluation (`ml/artifacts/manifest.json`), this rule produces **74.12 false alerts per 100 on-time trips** at baseline and **100.0 false alerts per 100 on-time trips** when `>= 15` minutes of GPS are masked.
2. **Naive Distance-Speed ETA Limitations:** Static Haversine estimation (`RULE_BASED_HAVERSINE_V1`) treats missing speed poorly and ignores observed stop duration, dispatch slippage, rain, and corridor congestion variance (measured test MAE = **32.163 minutes**).
3. **Access & Driver Inclusion Gaps:** Standard fleet apps require permanent driver accounts, smartphone apps, or spoken voice OTP responses, excluding drivers who cannot speak, hear a voice call, read SMS text, or operate a smartphone.
4. **Multi-Tenant & Warehouse Boundary Risks:** Client-side state cannot enforce organization isolation, warehouse scoping, two-person exception approvals, or immediate session revocation.

---

## 3. Alignment with Thrust Areas (10%)
- **AI & Data Science for Smart Logistics:** Leakage-free ETA regression, calibrated late-delivery classification, Isolation Forest telemetry anomaly detection, and TreeSHAP explainability.
- **Accessible & Inclusive Computing:** Silent-first verification, visual equivalents for all audio prompts, DTMF keypad fallback, single-use Warehouse QR, and two-person accessible exceptions without recording medical/disability attributes.
- **Trustworthy & Auditable Systems:** Server-enforced multi-tenant RBAC, immutable audit trails, consent-governed GPS tracking, and customer privacy masking.

---

## 4. Objectives
1. Demonstrate server-enforced multi-tenant RBAC from Platform Super Admin → Organization Owner → Company Admin / Operations / Warehouse Manager → Dispatcher / Auditor, plus token-scoped Driver and sanitized Customer views.
2. Provide five interchangeable accessible driver verification channels while strictly decoupling assignment acceptance, channel verification, physical parcel confirmation, and GPS consent.
3. Build a reproducible, leak-free ML benchmark comparing `A1` (original rules), `A2` (gap-decoupled improved rules), and `A3` (calibrated `XGBoost`) across `0–45` minute GPS masking horizons.
4. Deliver explainable SHAP dashboards, an isolated counterfactual replay simulator, and an English/Tamil scoped AI assistant.

---

## 5. Existing System vs Proposed System & Novelty Assessment (15%)

| Dimension | Existing Baseline | Proposed LogiCore 2.0 |
|---|---|---|
| **Delay Classification** | Single flag mixing GPS staleness (`>15m`) with lateness | Independent outputs: `tracking_health`, `delivery_risk`, and `observed_status` |
| **ETA Estimation** | Static `1.18` detour + `1.24` peak factor (`32.163m` MAE) | Calibrated `XGBoost` + conformal 80% prediction interval (`8.082m` MAE) |
| **Missing Speed Handling** | Falls back to static tier speed | Training-median imputation paired with explicit `gps_missing_flag` & `gps_age_minutes` |
| **Driver Verification** | Spoken voice call + 4-digit OTP | 5 accessible channels (Silent Web/SMS, DTMF, SMS/WhatsApp, QR, 2-Person Exception) |
| **Access Control** | Single-company client state | FastAPI + SQLAlchemy server-enforced multi-tenant RBAC + MFA + immediate revocation |

**Honest Novelty Statement:** LogiCore does not claim a world-first algorithm. Its engineering and research contribution lies in **combining** (a) explicit decoupling of intermittent GPS health from delivery delay risk evaluated via progressive `0–45` minute checkpoint masking, (b) leakage-free comparison of repository rules vs improved rules vs calibrated gradient boosting, and (c) inclusive non-speaking/feature-phone pickup verification under strict two-person and multi-tenant RBAC controls.
