# SVCE Zero Review 2026–27 — Rubric Mapping & Attribution Ledger

**Institution:** Sri Venkateswara College of Engineering (SVCE)  
**Department:** B.Tech Artificial Intelligence and Data Science  
**Project Title:** LogiCore — Explainable Shipment ETA and Delay Prediction under Intermittent GPS Coverage  
**Student / Team Details:** `[TO BE COMPLETED: Student Names, Register Numbers, Batch, Internal Guide]`

---

## 1. Authorship Attribution (Strict Separation)

| Component | Attribution | Details |
|---|---|---|
| Base Frontend Logistics UI, 6 Tamil Nadu Hubs, Haversine Baseline (`RULE_BASED_HAVERSINE_V1`), Original Delay Rules (`A1`), Map & GPS Adapters | **LogiCore Base Platform Baseline** | Retained and preserved in `src/services/etaService.ts`, `src/services/delayDetectionService.ts`, `src/adapters/`, and `src/components/maps/`. |
| Multi-Tenant FastAPI + SQLAlchemy/Alembic Backend, Platform Super Admin CLI, Hierarchical RBAC + MFA + Invitations + Warehouse Scoping | **Student Addition (Milestone 1)** | `backend/app/`, `backend/cli.py`, `backend/alembic/`, `src/app/platform/`, `src/app/admin/team/`, `src/app/invite/[token]/`. |
| Accessible Multi-Channel Driver Pickup (Silent Web/SMS, DTMF Keypad, WhatsApp/SMS-Only, Single-Use Warehouse QR, Two-Person Exception) | **Student Addition (Milestone 2)** | `backend/app/routers/verification.py`, `src/app/driver/verify/[token]/page.tsx`. |
| Telemetry Jump/Out-of-Order Filtering, Atomic Driver Handover, Immutable Deadline & Customer Verification | **Student Addition (Milestone 3)** | `backend/app/routers/tracking.py`, `src/app/driver/tracking/[token]/page.tsx`. |
| Reproducible 50,000-Trip Synthetic Generator, Leak-Free Feature Builder, Experiments A–E (`A1` vs `A2` vs `A3`), 0–45m GPS Masking, TreeSHAP & Charts | **Student Addition (Milestone 4)** | `ml/data/`, `ml/features/`, `ml/experiments/`, `ml/scripts/`, `ml/artifacts/manifest.json`. |
| AI Intelligence Dashboards, Isolated Counterfactual Replay Lab, Scoped EN/TA Assistant, Route A* vs Dijkstra | **Student Addition (Milestones 5–6)** | `src/app/admin/ai/**`, `backend/app/routers/ai.py`, `src/app/api/ml-manifest/`. |

---

## 2. SVCE Zero Review Rubric-to-Evidence Table (100%)

| Rubric Area | Weight | Documentation Section | Code & Test Evidence |
|---|---|---|---|
| **Problem Identification** | **10%** | `docs/research/01_PROBLEM_OBJECTIVES_AND_GAP.md` §1–2 | Baseline stale-GPS false-alert proof (`74.12 / 100` in `ml/artifacts/manifest.json`) & `src/services/delayDetectionService.ts` |
| **Alignment with Thrust Areas** | **10%** | `docs/research/01_PROBLEM_OBJECTIVES_AND_GAP.md` §3 | Supply Chain Intelligence, Accessible Human-Centered AI, Edge/Telemetry Reliability |
| **Literature Survey & Recent Publications** | **15%** | `docs/research/02_LITERATURE_SURVEY.md` | Verified DOIs (`10.3390/math12132004`, `10.1109/DSInS64146.2024.10992222`, `10.58845/jstt.utt.2025.en.5.2.116-135`, `10.1080/21693277.2024.2425678`, `10.1145/3637528.3671548`, `10.3390/a16060286`) |
| **Novelty & Innovation** | **15%** | `docs/research/01_PROBLEM_OBJECTIVES_AND_GAP.md` §5 | Decoupled `tracking_health` vs `delivery_risk`, 0–45m masking evaluation, accessible non-speaking/feature-phone driver verification |
| **Technical Feasibility** | **15%** | `docs/research/03_METHODOLOGY_AND_MATHEMATICS.md` §1–3 | Running FastAPI + Next.js + SQLAlchemy/Alembic + XGBoost/scikit-learn locally on Apple Silicon M2 (`27.05s` full 50k training) |
| **Proposed Methodology** | **15%** | `docs/research/03_METHODOLOGY_AND_MATHEMATICS.md` & `06_MERMAID_DIAGRAMS.md` | Chronological trip-grouped splits, leak-free priors, A1/A2/A3 comparison, TreeSHAP waterfall, `ml/tests/test_ml_pipeline.py` |
| **Emerging Technology Integration** | **10%** | `docs/research/03_METHODOLOGY_AND_MATHEMATICS.md` §4 & `src/app/admin/ai/*` | Calibrated XGBoost, Isolation Forest, native TreeSHAP, WebSockets, A* vs Dijkstra routing, optional local Ollama EN/TA assistant |
| **Expected Outcomes & Project Planning** | **10%** | `docs/research/04_ACTUAL_EVALUATION_AND_PLANNING.md` & `05_ZERO_REVIEW_12_SLIDE_OUTLINE.md` | Measured metrics (`MAE 8.082m`, `FA/100 19.33`), 8-week schedule, 12-slide Zero Review deck |
