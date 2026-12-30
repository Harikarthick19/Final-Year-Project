# 05 — SVCE Zero Review 2026–27: 12-Slide Presentation Outline

> Note: Fill `[TO BE COMPLETED]` fields (team member names, register numbers, guide name) prior to submission.

1. **Slide 1 — Title & Team:** *LogiCore — Explainable Shipment ETA and Delay Prediction under Intermittent GPS Coverage* | Sri Venkateswara College of Engineering, Dept. of AI & DS | `[Team Names, Reg Nos, Guide Name]`.
   *Speaker Notes:* Introduce LogiCore (Intelligent Logistics and Shipment Tracking Platform) and clarify the B.Tech AI & DS engineering + research scope at Sri Venkateswara College of Engineering.
2. **Slide 2 — Introduction & Real-World Context:** Tamil Nadu 6-hub freight network (`Chennai`, `Coimbatore`, `Trichy`, `Madurai`, `Salem`, `Hosur`) and multi-stakeholder workflows (Operator, Company, Driver, Customer).
   *Speaker Notes:* Highlight the two demo questions: access provenance/revocation and intermittent-GPS delay evidence.
3. **Slide 3 — Problem Identification (10%):** Why cellular dead zones & locked phones break naive stale-GPS delay rules (`74.12` → `100` false alerts per 100 on-time trips) and why driver apps exclude non-speaking/feature-phone drivers.
4. **Slide 4 — Limitations of Existing Systems:** Static Haversine ETA (`32.16m` MAE), single-company client auth, voice-only OTP assumptions.
5. **Slide 5 — Literature Survey (15%):** Comparison of 6 verified recent studies (`Mathematics 2024`, `IEEE DSInS 2024`, `JSTT 2025`, `PMR 2024`, `Algorithms 2023`, `KDD 2024 LaDe`).
6. **Slide 6 — Research Gap & Novelty (15%):** Decoupling `tracking_health` from `delivery_risk` under progressive 0–45m GPS masking + accessible multi-channel pickup.
7. **Slide 7 — Proposed Solution Overview:** Dual-portal 3D Spatial Glass UI + FastAPI Multi-Tenant RBAC + 5 Accessible Driver Channels + Explainable AI Intelligence.
8. **Slide 8 — AI & ML Methodology (15%):** 25 leak-free checkpoint features, 70/15/15 chronological trip split, A1 vs A2 vs A3 (`XGBRegressor` + Calibrated `XGBClassifier` + `IsolationForest` + TreeSHAP).
9. **Slide 9 — System & Security Architecture (15%):** Platform Super Admin CLI bootstrap, Owner → Admin → Manager → Dispatcher → Driver/Customer trust boundaries, atomic handover & immutable deadlines.
10. **Slide 10 — Dataset & Feasibility (15%):** 50,000 synthetic TN corridor trips (200k checkpoints) + Cainiao LaDe isolation, trained locally on Apple Silicon M2 in `27.05s`.
11. **Slide 11 — Experimental Evaluation & Live Demo (10%):** Real measured results (`8.082m` MAE, `19.33` false alerts/100 at `0.9959` recall, `20.36` vs `100.0` at 20m GPS gap) + live Isolated Replay & Customer Tracking demo.
12. **Slide 12 — Eight-Week Timeline, Future Work & References (10%):** 8-week milestone breakdown, live hardware GPS & carrier trials as future work, and verified DOI bibliography.
