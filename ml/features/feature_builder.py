from __future__ import annotations

import numpy as np
import pandas as pd


LEAKAGE_FORBIDDEN_COLUMNS = {
    "actual_arrival_ts",
    "target_remaining_minutes",
    "target_is_late",
    "completed_trip_duration",
    "final_status",
    "revised_promise",
    "existing_delay_flag",
}

NUMERIC_FEATURES = [
    "route_distance_km",
    "remaining_distance_km",
    "route_progress",
    "corridor_deviation_km",
    "priority_weight",
    "vehicle_class_code",
    "departure_hour",
    "weekday",
    "is_peak_hour",
    "dispatch_slippage_min",
    "handover_count",
    "last_usable_speed_kmh",
    "rolling_speed_kmh",
    "corridor_hist_speed_kmh",
    "corridor_hist_duration_min",
    "observed_stop_count",
    "observed_stop_duration_min",
    "minutes_to_original_deadline",
    "gps_age_minutes",
    "gps_fix_frequency_per_hr",
    "gps_accuracy_meters",
    "gps_missing_flag",
    "gps_source_code",
    "rain_level",
    "traffic_index",
]

PRIORITY_MAP = {"STANDARD": 1, "EXPRESS": 2, "CRITICAL": 3}
VEHICLE_MAP = {
    "Mini Truck": 1,
    "Light Commercial Vehicle": 2,
    "Heavy Truck": 3,
    "Container Truck": 4,
}
GPS_SOURCE_MAP = {
    "BROWSER_GEOLOCATION": 1,
    "VEHICLE_HARDWARE": 2,
    "NATIVE_APP_SIM": 3,
}


def chronological_trip_split(
    df: pd.DataFrame,
    train_frac: float = 0.70,
    val_frac: float = 0.15,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """
    Splits strictly by complete trip & chronological dispatch order so zero checkpoints
    or masked copies of a trip leak across partitions.
    """
    trip_order = (
        df.groupby("trip_id")["scheduled_dispatch_ts"]
        .first()
        .sort_values()
        .index.to_list()
    )
    n = len(trip_order)
    t_end = int(n * train_frac)
    v_end = int(n * (train_frac + val_frac))

    train_ids = set(trip_order[:t_end])
    val_ids = set(trip_order[t_end:v_end])
    test_ids = set(trip_order[v_end:])

    return (
        df[df["trip_id"].isin(train_ids)].copy(),
        df[df["trip_id"].isin(val_ids)].copy(),
        df[df["trip_id"].isin(test_ids)].copy(),
    )


def fit_corridor_priors(train_df: pd.DataFrame) -> dict[str, dict[str, float]]:
    """Computes historical corridor speed & duration strictly on the training partition."""
    grouped = train_df.groupby("corridor").agg(
        corridor_hist_speed_kmh=("rolling_speed_kmh", "median"),
        corridor_hist_duration_min=("route_distance_km", "median"),
    )
    # Estimate typical corridor duration in minutes using training median speed
    grouped["corridor_hist_duration_min"] = (
        grouped["corridor_hist_duration_min"]
        / grouped["corridor_hist_speed_kmh"].clip(lower=18.0)
    ) * 60.0
    return grouped.to_dict(orient="index")


def build_feature_matrix(
    df: pd.DataFrame,
    corridor_priors: dict[str, dict[str, float]],
    speed_impute_median: float | None = None,
) -> tuple[pd.DataFrame, float]:
    out = df.copy()
    out["priority_weight"] = out["priority"].map(PRIORITY_MAP).fillna(1).astype(float)
    out["vehicle_class_code"] = out["vehicle_class"].map(VEHICLE_MAP).fillna(1).astype(float)
    out["gps_source_code"] = out["gps_source"].map(GPS_SOURCE_MAP).fillna(1).astype(float)

    out["corridor_hist_speed_kmh"] = out["corridor"].map(
        lambda c: corridor_priors.get(c, {}).get("corridor_hist_speed_kmh", 44.0)
    )
    out["corridor_hist_duration_min"] = out["corridor"].map(
        lambda c: corridor_priors.get(c, {}).get("corridor_hist_duration_min", 240.0)
    )

    if speed_impute_median is None:
        med = out["last_usable_speed_kmh"].median()
        speed_impute_median = float(med) if pd.notna(med) else 44.0

    # Never treat missing speed as zero; impute from training-partition median while keeping gps_missing_flag
    out["last_usable_speed_kmh"] = out["last_usable_speed_kmh"].fillna(speed_impute_median)

    assert not (LEAKAGE_FORBIDDEN_COLUMNS & set(NUMERIC_FEATURES)), "Feature leakage detected!"
    return out[NUMERIC_FEATURES].astype(float), speed_impute_median


def apply_gps_masking(df: pd.DataFrame, hide_minutes: float) -> pd.DataFrame:
    """
    Replays checkpoints with `hide_minutes` of preceding GPS observations hidden
    and rebuilds every affected feature without touching targets.
    """
    if hide_minutes <= 0:
        return df.copy()
    masked = df.copy()
    masked["gps_age_minutes"] = masked["gps_age_minutes"] + hide_minutes
    masked["gps_missing_flag"] = (masked["gps_age_minutes"] > 15.0).astype(int)
    masked["gps_fix_frequency_per_hr"] = np.maximum(
        0.2, masked["gps_fix_frequency_per_hr"] * np.exp(-hide_minutes / 30.0)
    )
    # Older fixes mean last known remaining distance lags further behind current position
    est_travelled_during_gap_km = (masked["rolling_speed_kmh"] * (hide_minutes / 60.0)) * 0.5
    masked["remaining_distance_km"] = np.minimum(
        masked["route_distance_km"],
        masked["remaining_distance_km"] + est_travelled_during_gap_km,
    )
    if hide_minutes >= 25:
        masked["last_usable_speed_kmh"] = np.nan
    return masked
