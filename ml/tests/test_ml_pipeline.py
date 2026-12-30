from __future__ import annotations

from ml.data.synthetic_generator import generate_synthetic_dataset, validate_and_clean_dataset
from ml.experiments.run_pipeline import run_full_ml_pipeline
from ml.features.feature_builder import (
    LEAKAGE_FORBIDDEN_COLUMNS,
    NUMERIC_FEATURES,
    apply_gps_masking,
    chronological_trip_split,
)


def test_chronological_trip_split_and_no_leakage():
    raw = generate_synthetic_dataset(n_trips=300, seed=7)
    df, report = validate_and_clean_dataset(raw)
    assert report["unique_trips"] == 300
    assert not (LEAKAGE_FORBIDDEN_COLUMNS & set(NUMERIC_FEATURES))

    tr, va, te = chronological_trip_split(df)
    tr_ids, va_ids, te_ids = set(tr["trip_id"]), set(va["trip_id"]), set(te["trip_id"])
    assert tr_ids.isdisjoint(va_ids)
    assert tr_ids.isdisjoint(te_ids)
    assert va_ids.isdisjoint(te_ids)

    # Chronological ordering preserved
    assert tr["scheduled_dispatch_ts"].max() <= va["scheduled_dispatch_ts"].min()
    assert va["scheduled_dispatch_ts"].max() <= te["scheduled_dispatch_ts"].min()

    # Masking increases gps_age_minutes without touching target labels
    masked = apply_gps_masking(te, 20.0)
    assert (masked["gps_age_minutes"] >= te["gps_age_minutes"] + 20.0 - 1e-6).all()
    assert (masked["target_is_late"] == te["target_is_late"]).all()


def test_pipeline_end_to_end_smoke():
    manifest = run_full_ml_pipeline(n_trips=600, seed=11, save_figures=False)
    assert manifest["dataset"]["unique_trips"] == 600
    assert "XGBoost" in manifest["regression_experiment_a"]
    assert "XGBoost (Calibrated)" in manifest["classification_experiment_b"]
    assert len(manifest["research_comparison_experiment_d"]["gps_masking_curve"]) == 8
