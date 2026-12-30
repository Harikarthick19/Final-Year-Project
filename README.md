# LogiCore — Explainable Shipment ETA and Delay Prediction under Intermittent GPS Coverage

**Project Context:** LogiCore — B.Tech Artificial Intelligence and Data Science Final Year Project, Sri Venkateswara College of Engineering (Developer: Thanneermalai S)  
**Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Zustand, TanStack Query, Recharts, Leaflet, Framer Motion, FastAPI, SQLAlchemy 2.0, Alembic, scikit-learn, XGBoost.

---

## Tested Setup on macOS Apple Silicon (M2)

### 1. Prerequisites
- Node.js `>= 20` and npm `>= 10`
- Python `3.10+`
- Homebrew OpenMP runtime for XGBoost on Apple Silicon:
  ```bash
  HOMEBREW_NO_AUTO_UPDATE=1 brew install libomp
  ```

### 2. Install Frontend & Python Dependencies
```bash
cp .env.example .env.local
npm install

python3 -m venv .venv --system-site-packages
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/pip install -r ml/requirements.txt
```

### 3. Database Migration, First Operator Bootstrap & Disposable Demo Seed
```bash
# Reversible Alembic schema migration
.venv/bin/alembic -c backend/alembic.ini upgrade head

# Bootstrap the single initial Platform Super Admin (no fixed password; prompts securely if --password omitted)
.venv/bin/python -m backend.cli bootstrap-super-admin --email super@logicore.example

# Seed two fictional companies, 6 Tamil Nadu hubs, roles, vehicles, accessible drivers & demo shipments
.venv/bin/python -m backend.cli seed-demo
```

> **Safe Reset (Disposable Demo Data Only):** Remove only the local dev SQLite file (`rm -f backend/logicore.db`) and re-run `alembic upgrade head` + `seed-demo`. Never run against a production `DATABASE_URL`.

### 4. Train & Evaluate ML Pipeline (Experiments A–E)
```bash
# Full 50,000-trip experiment (~27s on Apple Silicon M2)
.venv/bin/python -m ml.scripts.run_all --n-trips 50000

# Fast 5,000-trip smoke profile
.venv/bin/python -m ml.scripts.run_all --fast
```
Outputs are written to `ml/artifacts/manifest.json`, `ml/artifacts/*.json`, and `ml/reports/figures/*.png`.

### 5. Start Both Servers
```bash
# Terminal 1 — FastAPI Backend (port 8000)
.venv/bin/python -m uvicorn backend.app.main:app --reload --port 8000

# Terminal 2 — Next.js Frontend (port 3000)
npm run dev
```
Optional local Ollama for `/admin/ai/assistant` (structured analytics fallback works automatically if Ollama is absent):
```bash
ollama serve
ollama pull llama3.1:8b
```

### 6. Run All Verification Suites
```bash
# Backend RBAC, accessible driver verification, tracking & AI tests
.venv/bin/python -m pytest backend/tests/ -v

# ML leakage, chronological split & end-to-end smoke tests
.venv/bin/python -m pytest ml/tests/ -v

# Frontend TypeScript, ESLint, unit tests & production build
npm run typecheck
npm run lint
npm test
npm run build
```

---

## 5-Minute College Review Walkthrough

1. **Access Provenance & Revocation (`/platform` → `/admin/team` → `/login`):**
   - Demonstrate `test_first_acceptance_two_companies_warehouse_scope_and_suspension` (two companies, Chennai-only dispatcher denied Madurai access, immediate `401` after suspension) and inspect the live Team Management permission preview at [http://localhost:3000/admin/team](http://localhost:3000/admin/team).
2. **Accessible Silent Driver Pickup (`/driver/verify/[token]`):**
   - Switch text size (`A+` / `A++`), switch language to **Tamil**, pick **Silent SMS / Web** (no voice required), inspect **DTMF (1–5)**, **Warehouse QR**, and **Two-Person Staff Assisted** exception controls.
3. **Intermittent GPS vs Actual Delivery Risk (`/admin/ai` & `/admin/ai/simulation`):**
   - Open [http://localhost:3000/admin/ai/simulation](http://localhost:3000/admin/ai/simulation) with preset **"GPS Absent 20m — Truck Arrives On Time"**, freeze checkpoint, compare `A1` (false late alert) vs `A2` vs `A3`, and click **Reveal Outcome**.
4. **Measured Research & SHAP Explainability (`/admin/ai/model-performance` & `/admin/ai/anomalies`):**
   - Show the 50,000-trip regression (`XGBoost MAE 8.082m` vs `Haversine 32.163m`), `0–45m` GPS masking curve (`A1 74.12 → 100.0` vs `A3 19.33 → 24.04` false alerts/100), and TreeSHAP feature contributions.
5. **Customer Privacy & Bilingual Assistant (`/track/SHP-2026-1001` & `/admin/ai/assistant`):**
   - Show sanitized customer tracking (no driver PII/phone/token) and run a Tamil query in `/admin/ai/assistant`.

---

## Key Documentation
- [Implementation Status Ledger](./docs/IMPLEMENTATION_STATUS.md)
- [Architecture Overview](./docs/ARCHITECTURE.md)
- [Backend API Contract](./docs/API_INTEGRATION_CONTRACT.md)
- [SVCE Zero Review 2026–27 Documentation](./docs/research/00_RUBRIC_EVIDENCE_AND_ATTRIBUTION.md)
