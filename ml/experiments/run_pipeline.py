from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# Ensure Matplotlib cache uses a writable directory inside sandbox/macOS
os.environ.setdefault("MPLCONFIGDIR", "/tmp/logicore-mplconfig")

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
import xgboost as xgb
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import (
    HistGradientBoostingRegressor,
    IsolationForest,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    median_absolute_error,
    precision_score,
    r2_score,
    roc_auc_score,
    roc_curve,
    precision_recall_curve,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

from ml.data.synthetic_generator import generate_synthetic_dataset, validate_and_clean_dataset
from ml.features.feature_builder import (
    NUMERIC_FEATURES,
    apply_gps_masking,
    build_feature_matrix,
    chronological_trip_split,
    fit_corridor_priors,
)


ROOT_ML = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = ROOT_ML / "artifacts"
FIGURES_DIR = ROOT_ML / "reports" / "figures"


def original_haversine_eta_minutes(df: pd.DataFrame) -> np.ndarray:
    """
    Exact reproduction of src/services/etaService.ts (RULE_BASED_HAVERSINE_V1):
    - roadDistanceKm already scaled 1.18x in remaining_distance_km
    - trafficFactor = 1.24 during peak hours (08-11, 17-21) else 1.0
    - baseSpeed: last_usable_speed > 12 else CRITICAL=54, EXPRESS=48, STANDARD=42
    - effectiveSpeed = max(18, baseSpeed / trafficFactor)
    """
    priority_speed = df["priority"].map({"CRITICAL": 54.0, "EXPRESS": 48.0, "STANDARD": 42.0}).fillna(42.0)
    last_spd = df["last_usable_speed_kmh"].fillna(0.0)
    base_spd = np.where(last_spd > 12.0, last_spd, priority_speed)
    traffic_factor = np.where(df["is_peak_hour"] == 1, 1.24, 1.0)
    eff_speed = np.maximum(18.0, base_spd / traffic_factor)
    return np.maximum(8.0, np.round((df["remaining_distance_km"] / eff_speed) * 60.0))


def evaluate_regression_trip_averaged(
    df_meta: pd.DataFrame,
    y_true: np.ndarray,
    y_pred: np.ndarray,
    q_err: float | None = None,
) -> dict[str, Any]:
    """Averages checkpoint errors within each trip before comparing trips."""
    frame = pd.DataFrame(
        {
            "trip_id": df_meta["trip_id"].values,
            "y_true": y_true,
            "y_pred": y_pred,
            "abs_err": np.abs(y_true - y_pred),
            "sq_err": (y_true - y_pred) ** 2,
        }
    )
    trip_grp = frame.groupby("trip_id").mean(numeric_only=True)
    res = {
        "mae_min": round(float(trip_grp["abs_err"].mean()), 3),
        "medae_min": round(float(trip_grp["abs_err"].median()), 3),
        "mse": round(float(trip_grp["sq_err"].mean()), 3),
        "rmse_min": round(float(np.sqrt(trip_grp["sq_err"].mean())), 3),
        "r2": round(float(r2_score(trip_grp["y_true"], trip_grp["y_pred"])), 4),
    }
    if q_err is not None:
        cov = float(np.mean(np.abs(y_true - y_pred) <= q_err))
        res["interval_80_coverage"] = round(cov, 4)
        res["interval_80_half_width_min"] = round(float(q_err), 2)
    return res


def evaluate_classification_trip_level(
    df_meta: pd.DataFrame,
    y_prob: np.ndarray,
    threshold: float = 0.5,
) -> dict[str, Any]:
    """
    Counts the first pre-deadline warning once per trip and evaluates calibrated risk.
    """
    frame = pd.DataFrame(
        {
            "trip_id": df_meta["trip_id"].values,
            "y_true": df_meta["target_is_late"].values,
            "prob": y_prob,
            "mins_to_deadline": df_meta["minutes_to_original_deadline"].values,
        }
    )
    trip_agg = frame.groupby("trip_id").agg(
        y_true=("y_true", "first"),
        max_prob=("prob", "max"),
    )
    y_true_t = trip_agg["y_true"].values
    y_prob_t = trip_agg["max_prob"].values
    y_pred_t = (y_prob_t >= threshold).astype(int)

    tn, fp, fn, tp = confusion_matrix(y_true_t, y_pred_t, labels=[0, 1]).ravel()
    on_time_total = max(1, int((y_true_t == 0).sum()))
    false_alerts_per_100 = (fp / on_time_total) * 100.0

    # Lead time on true positives (first pre-deadline warning)
    warned = frame[(frame["prob"] >= threshold) & (frame["y_true"] == 1) & (frame["mins_to_deadline"] > 0)]
    first_warn = warned.groupby("trip_id")["mins_to_deadline"].max()
    mean_lead_min = float(first_warn.mean()) if len(first_warn) > 0 else 0.0

    return {
        "precision": round(float(precision_score(y_true_t, y_pred_t, zero_division=0)), 4),
        "recall": round(float(recall_score_safe(y_true_t, y_pred_t)), 4),
        "f1": round(float(f1_score(y_true_t, y_pred_t, zero_division=0)), 4),
        "accuracy": round(float(accuracy_score(y_true_t, y_pred_t)), 4),
        "roc_auc": round(float(roc_auc_score(y_true_t, y_prob_t)), 4) if len(np.unique(y_true_t)) > 1 else 0.5,
        "pr_auc": round(float(average_precision_score(y_true_t, y_prob_t)), 4) if len(np.unique(y_true_t)) > 1 else 0.0,
        "brier_score": round(float(brier_score_loss(y_true_t, y_prob_t)), 4),
        "false_alerts_per_100_ontime": round(float(false_alerts_per_100), 2),
        "mean_warning_lead_min": round(mean_lead_min, 1),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def recall_score_safe(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    pos = int((y_true == 1).sum())
    if pos == 0:
        return 0.0
    tp = int(((y_true == 1) & (y_pred == 1)).sum())
    return tp / pos


def run_a1_a2_rules(df: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    """
    A1: Original repository delay rules (stale_gps > 15m triggers automatic delay + 45m floor).
    A2: Improved rules separating GPS signal loss from delivery lateness.
    """
    hav_eta = original_haversine_eta_minutes(df)
    mins_left = df["minutes_to_original_deadline"].values

    # A1 original: >15m GPS stale triggers late alert automatically!
    a1_late = (
        (df["gps_age_minutes"].values > 15.0)
        | (df["corridor_deviation_km"].values > 12.0)
        | (df["dispatch_slippage_min"].values > 30.0)
        | ((hav_eta - mins_left) > 15.0)
    ).astype(int)

    # A2 improved: ignores GPS gap alone, evaluates physical route & speed slack
    a2_late = (
        (df["corridor_deviation_km"].values > 12.0)
        | (df["dispatch_slippage_min"].values > 30.0)
        | (df["observed_stop_duration_min"].values > 35.0)
        | ((hav_eta - mins_left) > 10.0)
    ).astype(int)
    return a1_late, a2_late


def run_full_ml_pipeline(
    n_trips: int = 50000,
    seed: int = 42,
    save_figures: bool = True,
) -> dict[str, Any]:
    t0 = time.time()
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)

    raw_df = generate_synthetic_dataset(n_trips=n_trips, seed=seed, checkpoints_per_trip=4)
    df, data_report = validate_and_clean_dataset(raw_df)

    train_df, val_df, test_df = chronological_trip_split(df, 0.70, 0.15)
    priors = fit_corridor_priors(train_df)

    X_train, speed_med = build_feature_matrix(train_df, priors)
    X_val, _ = build_feature_matrix(val_df, priors, speed_med)
    X_test, _ = build_feature_matrix(test_df, priors, speed_med)

    y_train_reg = train_df["target_remaining_minutes"].values
    y_val_reg = val_df["target_remaining_minutes"].values
    y_test_reg = test_df["target_remaining_minutes"].values

    y_train_cls = train_df["target_is_late"].values
    y_val_cls = val_df["target_is_late"].values

    # =========================================================
    # EXPERIMENT A: Remaining-Time Regression
    # =========================================================
    reg_results: dict[str, Any] = {}

    # 1. Haversine formula baseline
    hav_test_pred = original_haversine_eta_minutes(test_df)
    reg_results["Haversine Baseline (V1)"] = evaluate_regression_trip_averaged(test_df, y_test_reg, hav_test_pred)

    # 2. Historical Corridor Median
    corridor_medians = train_df.groupby("corridor")["target_remaining_minutes"].median().to_dict()
    global_med = float(train_df["target_remaining_minutes"].median())
    med_pred = test_df["corridor"].map(lambda c: corridor_medians.get(c, global_med)).values
    reg_results["Historical Corridor Median"] = evaluate_regression_trip_averaged(test_df, y_test_reg, med_pred)

    # 3. Linear Regression
    lin_reg = make_pipeline(StandardScaler(), LinearRegression()).fit(X_train, y_train_reg)
    reg_results["Linear Regression"] = evaluate_regression_trip_averaged(test_df, y_test_reg, lin_reg.predict(X_test))

    # 4. Random Forest Regressor
    rf_reg = RandomForestRegressor(n_estimators=60, max_depth=12, n_jobs=-1, random_state=seed).fit(X_train, y_train_reg)
    reg_results["Random Forest"] = evaluate_regression_trip_averaged(test_df, y_test_reg, rf_reg.predict(X_test))

    # 5. Gradient Boosting (HistGradientBoostingRegressor)
    hgb_reg = HistGradientBoostingRegressor(max_iter=120, max_depth=8, random_state=seed).fit(X_train, y_train_reg)
    reg_results["Gradient Boosting"] = evaluate_regression_trip_averaged(test_df, y_test_reg, hgb_reg.predict(X_test))

    # 6. XGBoost Regressor + 80% conformal residual interval calibrated on validation set
    xgb_reg = xgb.XGBRegressor(
        n_estimators=180,
        max_depth=6,
        learning_rate=0.07,
        subsample=0.85,
        colsample_bytree=0.85,
        n_jobs=-1,
        random_state=seed,
    )
    xgb_reg.fit(X_train, y_train_reg)
    val_q80 = float(np.quantile(np.abs(y_val_reg - xgb_reg.predict(X_val)), 0.80))
    xgb_test_pred = xgb_reg.predict(X_test)
    reg_results["XGBoost"] = evaluate_regression_trip_averaged(test_df, y_test_reg, xgb_test_pred, q_err=val_q80)

    # =========================================================
    # EXPERIMENT B: Late-Delivery Classification (Calibrated)
    # =========================================================
    cls_results: dict[str, Any] = {}

    lr_cls = make_pipeline(StandardScaler(), LogisticRegression(max_iter=400)).fit(X_train, y_train_cls)
    cls_results["Logistic Regression"] = evaluate_classification_trip_level(
        test_df, lr_cls.predict_proba(X_test)[:, 1], 0.50
    )

    dt_cls = DecisionTreeClassifier(max_depth=8, random_state=seed).fit(X_train, y_train_cls)
    cls_results["Decision Tree"] = evaluate_classification_trip_level(
        test_df, dt_cls.predict_proba(X_test)[:, 1], 0.50
    )

    rf_cls = RandomForestClassifier(n_estimators=60, max_depth=12, n_jobs=-1, random_state=seed).fit(X_train, y_train_cls)
    cls_results["Random Forest"] = evaluate_classification_trip_level(
        test_df, rf_cls.predict_proba(X_test)[:, 1], 0.50
    )

    xgb_base = xgb.XGBClassifier(
        n_estimators=180,
        max_depth=5,
        learning_rate=0.07,
        subsample=0.85,
        colsample_bytree=0.85,
        eval_metric="logloss",
        n_jobs=-1,
        random_state=seed,
    )
    xgb_base.fit(X_train, y_train_cls)
    xgb_cal = CalibratedClassifierCV(xgb_base, method="sigmoid", cv="prefit")
    xgb_cal.fit(X_val, y_val_cls)
    xgb_test_prob = xgb_cal.predict_proba(X_test)[:, 1]
    cls_results["XGBoost (Calibrated)"] = evaluate_classification_trip_level(test_df, xgb_test_prob, 0.50)

    # Select Low / Moderate / High / Critical bands on validation probabilities
    val_probs = xgb_cal.predict_proba(X_val)[:, 1]
    risk_thresholds = {
        "LOW": [0.0, 0.25],
        "MODERATE": [0.25, 0.50],
        "HIGH": [0.50, 0.75],
        "CRITICAL": [0.75, 1.0],
        "val_positive_rate": round(float(y_val_cls.mean()), 4),
    }

    # =========================================================
    # EXPERIMENT C: GPS Reliability & Isolation Forest Anomaly
    # =========================================================
    iso = IsolationForest(contamination=0.08, random_state=seed, n_jobs=-1)
    anomaly_cols = ["gps_age_minutes", "corridor_deviation_km", "rolling_speed_kmh", "observed_stop_duration_min"]
    iso.fit(X_train[anomaly_cols])
    iso_preds = iso.predict(X_test[anomaly_cols])  # -1 = anomaly
    iso_anomaly_rate = round(float((iso_preds == -1).mean()), 4)

    # =========================================================
    # EXPERIMENT D: Core Research Comparison (A1 vs A2 vs A3) & GPS Masking
    # =========================================================
    a1_pred, a2_pred = run_a1_a2_rules(test_df)
    a1_metrics = evaluate_classification_trip_level(test_df, a1_pred.astype(float), 0.5)
    a2_metrics = evaluate_classification_trip_level(test_df, a2_pred.astype(float), 0.5)
    a3_metrics = cls_results["XGBoost (Calibrated)"]

    mask_horizons = [0, 5, 10, 15, 20, 30, 35, 45]
    masking_curve: list[dict[str, Any]] = []
    for hm in mask_horizons:
        m_df = apply_gps_masking(test_df, hm)
        X_m, _ = build_feature_matrix(m_df, priors, speed_med)
        a1_m, a2_m = run_a1_a2_rules(m_df)
        a3_prob_m = xgb_cal.predict_proba(X_m)[:, 1]
        a3_eta_m = xgb_reg.predict(X_m)

        m_a1 = evaluate_classification_trip_level(m_df, a1_m.astype(float), 0.5)
        m_a2 = evaluate_classification_trip_level(m_df, a2_m.astype(float), 0.5)
        m_a3 = evaluate_classification_trip_level(m_df, a3_prob_m, 0.5)
        m_eta = evaluate_regression_trip_averaged(m_df, y_test_reg, a3_eta_m)

        masking_curve.append(
            {
                "masked_minutes": hm,
                "a1_false_alerts_per_100": m_a1["false_alerts_per_100_ontime"],
                "a2_false_alerts_per_100": m_a2["false_alerts_per_100_ontime"],
                "a3_false_alerts_per_100": m_a3["false_alerts_per_100_ontime"],
                "a1_recall": m_a1["recall"],
                "a2_recall": m_a2["recall"],
                "a3_recall": m_a3["recall"],
                "a3_eta_mae_min": m_eta["mae_min"],
            }
        )

    # Feature group ablation (zeroing/median-replacing one group at a time on test set)
    ablation_groups = {
        "Full Features": [],
        "Without GPS Age/Missingness": ["gps_age_minutes", "gps_fix_frequency_per_hr", "gps_missing_flag"],
        "Without Stop History": ["observed_stop_count", "observed_stop_duration_min"],
        "Without Prior Corridor Stats": ["corridor_hist_speed_kmh", "corridor_hist_duration_min"],
    }
    ablation_results: list[dict[str, Any]] = []
    for label, drop_cols in ablation_groups.items():
        X_ab = X_test.copy()
        for col in drop_cols:
            X_ab[col] = X_train[col].median()
        eta_ab = evaluate_regression_trip_averaged(test_df, y_test_reg, xgb_reg.predict(X_ab))
        cls_ab = evaluate_classification_trip_level(test_df, xgb_cal.predict_proba(X_ab)[:, 1], 0.5)
        ablation_results.append(
            {
                "group": label,
                "eta_mae_min": eta_ab["mae_min"],
                "roc_auc": cls_ab["roc_auc"],
                "false_alerts_per_100": cls_ab["false_alerts_per_100_ontime"],
            }
        )

    # =========================================================
    # EXPERIMENT E: Exact TreeSHAP Contributions & Charts
    # =========================================================
    dtest = xgb.DMatrix(X_test.iloc[:1500], feature_names=NUMERIC_FEATURES)
    contribs = xgb_reg.get_booster().predict(dtest, pred_contribs=True)[:, :-1]
    mean_abs_shap = np.mean(np.abs(contribs), axis=0)
    shap_ranking = sorted(
        [
            {"feature": f, "mean_abs_shap_minutes": round(float(v), 3)}
            for f, v in zip(NUMERIC_FEATURES, mean_abs_shap)
        ],
        key=lambda x: x["mean_abs_shap_minutes"],
        reverse=True,
    )

    # Save versioned XGBoost artefacts
    version_tag = f"logicore-xgb-{datetime.now(timezone.utc).strftime('%Y%m%d')}-s{seed}"
    xgb_reg.save_model(str(ARTIFACTS_DIR / "xgb_eta_regressor.json"))
    xgb_base.save_model(str(ARTIFACTS_DIR / "xgb_delay_classifier.json"))

    if save_figures:
        _generate_figures(
            reg_results=reg_results,
            y_test_cls=test_df.groupby("trip_id")["target_is_late"].first().values,
            y_prob_cls=pd.DataFrame({"trip_id": test_df["trip_id"].values, "p": xgb_test_prob})
            .groupby("trip_id")["p"]
            .max()
            .values,
            masking_curve=masking_curve,
            shap_ranking=shap_ranking[:10],
        )

    elapsed = round(time.time() - t0, 2)
    manifest: dict[str, Any] = {
        "active_version": version_tag,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "training_seconds": elapsed,
        "seed": seed,
        "dataset": {
            **data_report,
            "train_rows": len(train_df),
            "val_rows": len(val_df),
            "test_rows": len(test_df),
            "train_trips": int(train_df["trip_id"].nunique()),
            "val_trips": int(val_df["trip_id"].nunique()),
            "test_trips": int(test_df["trip_id"].nunique()),
        },
        "regression_experiment_a": reg_results,
        "classification_experiment_b": cls_results,
        "risk_thresholds": risk_thresholds,
        "anomaly_experiment_c": {
            "isolation_forest_anomaly_rate": iso_anomaly_rate,
            "separate_outputs": ["tracking_health", "delivery_risk", "observed_status"],
        },
        "research_comparison_experiment_d": {
            "a1_original_rules": a1_metrics,
            "a2_improved_rules": a2_metrics,
            "a3_learned_xgboost": a3_metrics,
            "gps_masking_curve": masking_curve,
            "ablation_results": ablation_results,
        },
        "explainability_experiment_e": {
            "method": "XGBoost Native Exact TreeSHAP (pred_contribs=True)",
            "units": "minutes (ETA regressor)",
            "top_features": shap_ranking[:12],
        },
    }

    (ARTIFACTS_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def _generate_figures(
    *,
    reg_results: dict[str, Any],
    y_test_cls: np.ndarray,
    y_prob_cls: np.ndarray,
    masking_curve: list[dict[str, Any]],
    shap_ranking: list[dict[str, Any]],
) -> None:
    sns.set_theme(style="whitegrid")

    # 1. Regression MAE Comparison
    names = list(reg_results.keys())
    maes = [reg_results[k]["mae_min"] for k in names]
    plt.figure(figsize=(8.5, 4.4))
    sns.barplot(x=maes, y=names, palette="Blues_d", hue=names, legend=False)
    plt.xlabel("Trip-Averaged MAE (minutes) — lower is better")
    plt.title("Experiment A: Remaining-Time ETA Regression Comparison")
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "model_comparison_eta.png", dpi=160)
    plt.close()

    # 2. GPS Masking False Alerts Curve (A1 vs A2 vs A3)
    hm = [r["masked_minutes"] for r in masking_curve]
    plt.figure(figsize=(8.5, 4.4))
    plt.plot(hm, [r["a1_false_alerts_per_100"] for r in masking_curve], marker="o", label="A1 Original Rules (>15m GPS Stale)")
    plt.plot(hm, [r["a2_false_alerts_per_100"] for r in masking_curve], marker="s", label="A2 Improved Rules (Gap-Decoupled)")
    plt.plot(hm, [r["a3_false_alerts_per_100"] for r in masking_curve], marker="^", label="A3 Calibrated XGBoost")
    plt.xlabel("Preceding GPS Observations Masked (minutes)")
    plt.ylabel("False Late Alerts per 100 On-Time Trips")
    plt.title("Experiment D: False Alert Rate under Intermittent GPS Masking")
    plt.legend()
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "gps_masking_ablation.png", dpi=160)
    plt.close()

    # 3. ROC & PR Curves
    fpr, tpr, _ = roc_curve(y_test_cls, y_prob_cls)
    prec, rec, _ = precision_recall_curve(y_test_cls, y_prob_cls)
    fig, axes = plt.subplots(1, 2, figsize=(9.5, 4.0))
    axes[0].plot(fpr, tpr, color="#0071E3", lw=2)
    axes[0].plot([0, 1], [0, 1], "--", color="#94a3b8")
    axes[0].set_title("ROC Curve (XGBoost Calibrated)")
    axes[0].set_xlabel("False Positive Rate")
    axes[0].set_ylabel("True Positive Rate")
    axes[1].plot(rec, prec, color="#16865C", lw=2)
    axes[1].set_title("Precision-Recall Curve")
    axes[1].set_xlabel("Recall")
    axes[1].set_ylabel("Precision")
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "roc_pr_curves.png", dpi=160)
    plt.close()

    # 4. SHAP Global Feature Importance
    feats = [r["feature"] for r in shap_ranking][::-1]
    vals = [r["mean_abs_shap_minutes"] for r in shap_ranking][::-1]
    plt.figure(figsize=(8.5, 4.6))
    plt.barh(feats, vals, color="#0EA5E9")
    plt.xlabel("Mean |SHAP Contribution| (minutes)")
    plt.title("Experiment E: Global Feature Importance (XGBoost TreeSHAP)")
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "shap_importance.png", dpi=160)
    plt.close()
