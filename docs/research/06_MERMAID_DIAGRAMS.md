# 06 — Mermaid Architecture & Workflow Diagrams (16 Diagrams)

> Checked against actual repository implementation. Proposed external integrations (live Exotel/Twilio/Ollama/PostGIS production servers) are explicitly marked **(Proposed / Adapter)**.

## 1. Overall Architecture
```mermaid
flowchart LR
  C["Customer Portal (/, /track)"] --> API["FastAPI / Next.js Boundary"]
  A["Admin & AI Portal (/admin/*, /platform)"] --> API
  D["Driver Accessible Flow (/driver/*)"] --> API
  API --> RBAC["RBAC & Session Guard"]
  RBAC --> DB["SQLAlchemy DB (SQLite Dev / PostGIS Proposed)"]
  API --> AI["ML & Explainability Engine (XGBoost + TreeSHAP)"]
  API --> EXT["Adapters: Voice/SMS/QR/GPS/Maps (Sim + Proposed Live)"]
```

## 2. AI Architecture
```mermaid
flowchart TD
  GPS["GPS & Checkpoint Stream"] --> FE["Leak-Free Feature Builder"]
  FE --> REG["XGBRegressor (Remaining ETA + 80% Interval)"]
  FE --> CLS["Calibrated XGBClassifier (Delay Risk Band)"]
  FE --> ANO["IsolationForest + Rules (Tracking Health & Anomaly)"]
  REG --> SHAP["Native TreeSHAP (Minutes Attribution)"]
  REG --> UI["/admin/ai/* Dashboards & Isolated Replay"]
  CLS --> UI
  ANO --> UI
  SHAP --> UI
```

## 3. Data Preprocessing
```mermaid
flowchart LR
  RAW["Synthetic 50k Trips / LaDe Extract"] --> DEDUP["Deduplicate (trip_id, checkpoint_idx)"]
  DEDUP --> SAN["Sanity Checks (distance > 0, target >= 0)"]
  SAN --> SPLIT["Chronological Trip Split 70/15/15"]
  SPLIT --> PRIOR["Fit Corridor Priors & Speed Median (Train Only)"]
  PRIOR --> MAT["Feature Matrix + Leakage Assertion"]
```

## 4. Training Pipeline
```mermaid
flowchart LR
  TR["Train Split (35,000 trips)"] --> M1["Regressors (Haversine, Median, LR, RF, HGB, XGB)"]
  TR --> M2["Classifiers (LR, DT, RF, XGB)"]
  VAL["Validation Split (7,500 trips)"] --> CAL["Platt Calibration & Conformal q80"]
  M1 --> TE["Holdout Test (7,500 trips)"]
  CAL --> TE
  TE --> ART["ml/artifacts/manifest.json + Models + PNGs"]
```

## 5. Inference Flow
```mermaid
flowchart TD
  REQ["POST /api/ai/predict/eta"] --> CHK["RBAC + Warehouse Scope Check"]
  CHK --> MAN{"Model Manifest Ready?"}
  MAN -- Yes --> RUN["Predict ETA + Risk + Tracking Health"]
  MAN -- No --> FB["Rule-Based Fallback"]
  RUN --> LOG["Persist PredictionRecord"]
  FB --> LOG
```

## 6. GPS Anomaly Detection
```mermaid
flowchart TD
  OBS["GPS Observation"] --> AGE{"GPS Age > 15m?"}
  AGE -- Yes --> TH["tracking_health = TEMPORARY_SIGNAL_LOSS"]
  AGE -- No --> SPD{"Speed < 2 km/h & Mid-Route?"}
  SPD -- Yes --> DEV{"Deviation > 12 km?"}
  DEV -- Yes --> RD["ROUTE_DEPARTURE"]
  DEV -- No --> ST["OBSERVED_STOP"]
  SPD -- No --> NM["NORMAL_MOVEMENT"]
```

## 7. Shipment States
```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> AWAITING_ASSIGNMENT
  AWAITING_ASSIGNMENT --> DRIVER_ASSIGNED
  DRIVER_ASSIGNED --> OTP_VERIFICATION_PENDING
  OTP_VERIFICATION_PENDING --> PICKUP_CONFIRMED
  OTP_VERIFICATION_PENDING --> VERIFICATION_FAILED
  PICKUP_CONFIRMED --> IN_TRANSIT
  IN_TRANSIT --> OUT_FOR_DELIVERY
  IN_TRANSIT --> DELAYED
  IN_TRANSIT --> DRIVER_REPLACEMENT_PENDING
  DRIVER_REPLACEMENT_PENDING --> PICKUP_CONFIRMED
  OUT_FOR_DELIVERY --> DELIVERED
  DELIVERED --> [*]
```

## 8. Accessible Verification Sequence
```mermaid
sequenceDiagram
  participant D as Dispatcher
  participant S as Server (/api/verification)
  participant Dr as Driver (Silent/DTMF/QR)
  participant M as Different Manager
  D->>S: Issue 6-digit challenge (language + channel)
  alt Silent Web / DTMF / QR
    Dr->>S: Verify code or scan single-use QR
    Dr->>S: Separate Confirm Physical Pickup
  else Two-Person Exception (Dead/No Phone)
    D->>S: Request exception + driver acknowledgement
    M->>S: Approve exception (self-approval blocked 403)
  end
  S-->>D: Status = PICKUP_CONFIRMED
```

## 9. Driver Handover
```mermaid
flowchart LR
  ACT["Old Assignment ACTIVE"] --> INIT["Admin Reassigns -> PENDING_HANDOVER"]
  INIT --> NEW["New Assignment Created (Same trackingId & vehicleId)"]
  NEW --> VER["New Driver Verifies OTP + Pickup"]
  VER --> SWAP["Atomic Transfer: Old = REPLACED (Revoked), New = ACTIVE"]
```

## 10. Explainability Flow
```mermaid
flowchart LR
  X["Checkpoint Features"] --> XGB["XGBRegressor Booster"]
  XGB --> CONTR["pred_contribs=True (TreeSHAP)"]
  CONTR --> WF["Waterfall Contributions (Minutes) + Timestamp"]
  WF --> DISC["Disclaimer: Observable Factors Only"]
```

## 11. Entity Relationships
```mermaid
erDiagram
  ORGANIZATION ||--o{ WAREHOUSE : owns
  ORGANIZATION ||--o{ MEMBERSHIP : employs
  USER ||--o{ MEMBERSHIP : holds
  WAREHOUSE ||--o{ SHIPMENT : dispatches
  SHIPMENT ||--o{ DRIVER_ASSIGNMENT : binds
  DRIVER ||--o{ DRIVER_ASSIGNMENT : accepts
  VEHICLE ||--o{ DRIVER_ASSIGNMENT : assigned
  DRIVER_ASSIGNMENT ||--o{ VERIFICATION_CHALLENGE : verifies
  DRIVER_ASSIGNMENT ||--o{ GPS_OBSERVATION : records
```

## 12. Use Cases
```mermaid
flowchart LR
  SA["Platform Super Admin"] --> UC1["Create Org & Invite Owner"]
  OW["Org Owner"] --> UC2["Invite Team & Transfer Ownership"]
  DI["Dispatcher"] --> UC3["Create Shipment & Assign Driver"]
  DR["Driver"] --> UC4["Silent/Accessible Pickup & Consented GPS"]
  CU["Customer"] --> UC5["Sanitized Tracking Lookup"]
```

## 13. Data Flow
```mermaid
flowchart LR
  IN["Driver GPS / Hardware Telemetry"] --> VAL["Validate Token, Consent & Jump Filter"]
  VAL --> DB["Persist GpsObservation"]
  DB --> AI["Compute ETA & Risk"]
  DB --> PUB["Sanitized Customer View (PII Masked)"]
```

## 14. Deployment (Local M2 & Proposed Prod)
```mermaid
flowchart TB
  FE["Next.js 16 (:3000)"] --> BE["FastAPI (:8000)"]
  BE --> DB["SQLite (Dev) / PostgreSQL+PostGIS (Proposed)"]
  BE --> ML["ML Artifacts (ml/artifacts/)"]
  BE --> OLL["Optional Local Ollama (:11434)"]
```

## 15. Experimental Comparison
```mermaid
flowchart LR
  TEST["7,500 Holdout Test Trips (0..45m GPS Masked)"] --> A1["A1 Original Rules: 74.12 -> 100.0 FA/100"]
  TEST --> A2["A2 Improved Rules: 33.15 -> 50.38 FA/100"]
  TEST --> A3["A3 Calibrated XGBoost: 19.33 -> 24.04 FA/100"]
```

## 16. Access Delegation Chain
```mermaid
flowchart TD
  CLI["CLI Bootstrap (Once)"] --> SA["Platform Super Admin"]
  SA --> OW["Organisation Owner (Invite)"]
  OW --> CA["Company Admin / Ops Manager"]
  CA --> WM["Warehouse Manager (Scoped)"]
  WM --> DI["Dispatcher (Local Scope)"]
  DI --> DR["Driver (Expiring Token Only)"]
```
