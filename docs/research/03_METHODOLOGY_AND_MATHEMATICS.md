# 03 — Proposed Methodology, Architecture, Datasets & Mathematics (15% + 10%)

## 1. Multi-Tenant & Accessible System Architecture
- **Backend (`backend/`):** FastAPI + SQLAlchemy 2.0 + Alembic migrations + JWT sessions backed by persisted `UserSession` revocation (`backend/app/models.py`).
- **RBAC Enforcement (`backend/app/rbac.py`):** Every query, mutation, export, AI prediction, and WebSocket enforces `organization_id` and `allowed_warehouse_ids`. Platform Super Admin (`PLATFORM_SUPER_ADMIN`) is bootstrapped once via CLI (`backend/cli.py`) and denied routine tenant cargo access unless an explicit, time-limited `SupportAccessGrant` exists.
- **Accessible Driver Flow (`backend/app/routers/verification.py`):**
  1. Assignment (`PENDING_VERIFICATION`) → Driver Accept/Decline → Channel Verification (`SMS_WEB`, `VOICE_DTMF`, `SMS_ONLY`/`WHATSAPP`, `WAREHOUSE_QR`, or Two-Person `ExceptionApproval`) → Separate Physical Consignment Pickup Confirmation → Optional Consented GPS (`ConsentEvent`).
  2. Dispatcher self-approval of accessible exceptions is blocked server-side (`HTTP 403`).

---

## 2. Dataset Provenance & Partitioning (`ml/data/`)
1. **Reproducible Synthetic Tamil Nadu Freight Dataset (`ml/data/synthetic_generator.py`):**
   - **Scale:** `50,000` trips × `4` pre-delivery checkpoints = `200,000` rows (`seed=42`), spanning 90 days across the 6 hubs (`Chennai`, `Coimbatore`, `Tiruchirappalli`, `Madurai`, `Salem`, `Hosur`).
   - **Measured Dataset Stats (`ml/artifacts/manifest.json`):** `200,000` clean rows (`0` duplicates), late trip rate `69.39%`, GPS gap rate (`>15m`) `24.07%`, missing speed rate `10.28%`.
   - **Crucial Experimental Control:** GPS signal gaps (`has_signal_gap`) are sampled independently of weather, traffic, breakdowns, and deadlines so signal loss does not artificially encode lateness.
2. **External Urban Reference (`ml/data/lade_loader.py`):** Supports optional `Cainiao-AI/LaDe` schema inspection, isolated from regional freight claims.
3. **Chronological Trip-Grouped Split (`ml/features/feature_builder.py`):**
   - `70%` Train (`35,000` trips / `140,000` rows)
   - `15%` Validation (`7,500` trips / `30,000` rows)
   - `15%` Holdout Test (`7,500` trips / `30,000` rows)
   - Corridor historical medians and speed imputation medians are fit **strictly on Train**, and `LEAKAGE_FORBIDDEN_COLUMNS` are asserted absent.

---

## 3. Mathematical Formulation

### A. Baseline Haversine ETA (`RULE_BASED_HAVERSINE_V1`)
$$d_{\text{road}} = 1.18 \times d_{\text{Haversine}}(\text{last\_fix}, \text{destination})$$
$$v_{\text{eff}} = \max\!\left(18,\; \frac{v_{\text{base}}}{\tau_{\text{peak}}}\right), \quad \tau_{\text{peak}} = \begin{cases} 1.24 & \text{if } h \in [8,11] \cup [17,21] \\ 1.00 & \text{otherwise} \end{cases}$$
$$\widehat{\text{ETA}}_{\text{baseline}} = \max\!\left(8,\; \text{round}\!\left(\frac{d_{\text{road}}}{v_{\text{eff}}} \times 60\right)\right)$$

### B. Remaining-Time Regression & Conformal 80% Interval
For checkpoint $c$ of trip $i$, target $y_{i,c} = t^{\text{actual}}_i - t^{\text{cp}}_{i,c}$ (minutes). Errors are averaged within each trip $i$ before computing test MAE, MedAE, RMSE, and $R^2$:
$$\text{MAE}_{\text{trip}} = \frac{1}{|T_{\text{test}}|} \sum_{i \in T_{\text{test}}} \left(\frac{1}{|C_i|} \sum_{c \in C_i} |y_{i,c} - \hat{y}_{i,c}|\right)$$
The validation 80th-percentile absolute residual $q_{0.80}$ yields prediction interval $[\hat{y} - q_{0.80},\; \hat{y} + q_{0.80}]$ (`±12.36` min, empirical test coverage `79.59%`).

### C. Calibrated Delay Risk & False-Alert Metric
`XGBClassifier` logits are Platt-calibrated (`CalibratedClassifierCV(method="sigmoid")`) on the validation split. Trips are flagged once at their maximum pre-deadline probability $\max_c \hat{p}_{i,c} \ge 0.50$, measuring false alerts per 100 on-time trips:
$$\text{FA}_{100} = 100 \times \frac{\text{FP}_{\text{trips}}}{\text{TN}_{\text{trips}} + \text{FP}_{\text{trips}}}$$

### D. Explainability (Native TreeSHAP)
Exact TreeSHAP attributions $\phi_j(x)$ from `XGBRegressor` (`pred_contribs=True`) decompose each ETA prediction additively in minutes:
$$\hat{y}(x) = \phi_0 + \sum_{j=1}^{M} \phi_j(x)$$
