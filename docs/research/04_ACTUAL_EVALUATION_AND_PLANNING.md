# 04 — Actual Measured Evaluation, Schedule, Paper Outline & Viva Q&A (10%)

> All metrics below are **real measured outputs** recorded in `ml/artifacts/manifest.json` (`active_version: logicore-xgb-20261230-s42`, run time `27.05s` on Apple Silicon M2, `50,000` trips, `7,500` holdout test trips).

---

## 1. Experiment A — Remaining-Time ETA Regression (Holdout Test, Trip-Averaged)

| Model | MAE (min) | MedAE (min) | RMSE (min) | $R^2$ | 80% Interval |
|---|---:|---:|---:|---:|---|
| **Haversine Baseline (`V1`)** | 32.163 | 24.983 | 49.126 | 0.8633 | — |
| **Historical Corridor Median** | 113.291 | 103.745 | 144.432 | 0.7480 | — |
| **Linear Regression** | 23.287 | 18.835 | 34.205 | 0.9359 | — |
| **Random Forest** | 11.581 | 9.734 | 17.448 | 0.9875 | — |
| **Gradient Boosting (`HGB`)** | 8.446 | 7.081 | 12.885 | 0.9948 | — |
| **XGBoost** | **8.082** | **6.731** | **12.544** | **0.9951** | `79.59%` coverage (`±12.36m`) |

---

## 2. Experiment B — Late-Delivery Classification (Holdout Test, Trip-Level)

| Model | Precision | Recall | F1 | Accuracy | ROC-AUC | PR-AUC | Brier | False Alerts / 100 On-Time | Mean Lead (min) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Logistic Regression** | 0.8993 | 0.9944 | 0.9444 | 0.9195 | 0.9896 | 0.9954 | 0.0558 | 24.59 | 341.3 |
| **Decision Tree** | 0.8810 | 0.9783 | 0.9271 | 0.8941 | 0.9628 | 0.9809 | 0.0763 | 29.17 | 339.9 |
| **Random Forest** | 0.9049 | 0.9893 | 0.9452 | 0.9211 | 0.9849 | 0.9931 | 0.0583 | 22.97 | 342.6 |
| **XGBoost (Calibrated)** | **0.9192** | **0.9959** | **0.9560** | **0.9369** | **0.9940** | **0.9973** | **0.0482** | **19.33** | **345.2** |

---

## 3. Experiment D — Core Research Comparison (`A1` vs `A2` vs `A3`) & GPS Masking

### Baseline (0 min Additional Masking)
| Method | False Alerts / 100 On-Time | Recall | Precision | F1 |
|---|---:|---:|---:|---:|
| **A1: Original Rules (`>15m` Stale GPS)** | **74.12** | 0.9831 | 0.7454 | 0.8480 |
| **A2: Improved Rules (Gap-Decoupled)** | **33.15** | 0.9833 | 0.8675 | 0.9218 |
| **A3: Calibrated XGBoost** | **19.33** | **0.9959** | **0.9192** | **0.9560** |

### Progressive Checkpoint GPS Masking (`0` to `45` Minutes Hidden)
| Masked GPS (min) | A1 FA/100 | A2 FA/100 | A3 FA/100 | A3 Recall | A3 ETA MAE (min) |
|---:|---:|---:|---:|---:|---:|
| `0` | 74.12 | 33.15 | **19.33** | 0.9959 | 8.082 |
| `5` | 74.25 | 34.64 | **19.72** | 0.9959 | 8.345 |
| `10` | 87.04 | 36.95 | **20.15** | 0.9971 | 8.521 |
| `15` | 100.00 | 39.18 | **20.40** | 0.9959 | 9.643 |
| `20` | 100.00 | 41.79 | **20.36** | 0.9954 | 10.647 |
| `30` | 100.00 | 39.48 | **22.71** | 0.9959 | 13.989 |
| `35` | 100.00 | 42.99 | **23.14** | 0.9961 | 15.090 |
| `45` | 100.00 | 50.38 | **24.04** | 0.9967 | 14.203 |

### Feature-Group Ablation & Top TreeSHAP Features
- Removing GPS Age/Missingness increased ETA MAE from `8.082m` to `11.246m`.
- Removing Stop History increased ETA MAE from `8.082m` to `11.362m`.
- Top TreeSHAP drivers (mean `|SHAP|` in minutes): `remaining_distance_km` (`114.403`), `rolling_speed_kmh` (`23.109`), `route_progress` (`12.185`), `dispatch_slippage_min` (`9.402`), `last_usable_speed_kmh` (`7.272`), `minutes_to_original_deadline` (`6.261`), `observed_stop_duration_min` (`6.047`), `gps_age_minutes` (`4.849`).

---

## 4. Eight-Week Project Plan & Future Work
- **Weeks 1–2:** Repository audit, LogiCore attribution boundary, literature verification, RBAC model, dataset schema.
- **Weeks 3–4:** Accessible 5-channel verification, consent GPS validation, synthetic 50k generator, Haversine & `A1`/`A2` baselines.
- **Weeks 5–6:** XGBoost/Calibrated models, `0–45m` masking experiments, `/admin/ai/*` dashboards, counterfactual simulation.
- **Weeks 7–8:** Holdout validation, accessibility & security regression testing, SVCE documentation & rehearsal.
- **Future Work:** Validate against real de-identified historical freight telemetry from live Tamil Nadu corridors and field-test hardware GPS units + live Exotel/Twilio accounts.

---

## 5. Concise Viva Questions & Answers
1. **Why did A1 hit 100 false alerts/100 on-time trips at >=15m masking?** Because the original `STALE_GPS_SIGNAL` rule flagged any shipment with GPS age > 15m as `DELAYED`, regardless of actual speed or deadline slack.
2. **How did you prevent data leakage?** By splitting strictly by complete `trip_id` chronologically (70/15/15), computing corridor priors only on train, and asserting `LEAKAGE_FORBIDDEN_COLUMNS` are absent.
3. **Why shouldn't missing speed be set to 0?** Setting missing speed to `0` misleads models into believing a moving truck in a cellular dead zone is stopped; we impute using the training median and retain `gps_missing_flag` + `gps_age_minutes`.
4. **How can a driver who cannot speak or use a smartphone verify pickup?** Via silent mobile web OTP, Warehouse QR + short code, or a two-person supervised exception approved by a different manager.
5. **Can a dispatcher approve their own accessible pickup exception?** No — `decide_accessible_exception` rejects self-approval with `HTTP 403`.
