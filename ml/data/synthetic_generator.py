from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd


TAMIL_NADU_HUBS = [
    ("Chennai", 13.1143, 80.1548),
    ("Coimbatore", 11.0283, 77.0266),
    ("Tiruchirappalli", 10.7905, 78.7047),
    ("Madurai", 9.8396, 78.0273),
    ("Salem", 11.7418, 78.0448),
    ("Hosur", 12.7409, 77.8253),
]

VEHICLE_CLASSES = ["Mini Truck", "Light Commercial Vehicle", "Heavy Truck", "Container Truck"]
PRIORITIES = ["STANDARD", "EXPRESS", "CRITICAL"]
GPS_SOURCES = ["BROWSER_GEOLOCATION", "VEHICLE_HARDWARE", "NATIVE_APP_SIM"]


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def generate_synthetic_dataset(
    n_trips: int = 50000,
    seed: int = 42,
    checkpoints_per_trip: int = 4,
) -> pd.DataFrame:
    """
    Reproducible synthetic Tamil Nadu freight corridor dataset generator.
    Varies GPS signal loss independently from true delivery lateness so a GPS gap
    does NOT artificially determine the target label.
    """
    rng = np.random.default_rng(seed)
    n_hubs = len(TAMIL_NADU_HUBS)

    origin_idx = rng.integers(0, n_hubs, size=n_trips)
    dest_offset = rng.integers(1, n_hubs, size=n_trips)
    dest_idx = (origin_idx + dest_offset) % n_hubs

    # Chronological span across 90 days
    base_start = datetime(2026, 9, 1, 6, 0, tzinfo=timezone.utc)
    start_offsets_min = rng.integers(0, 90 * 24 * 60, size=n_trips)
    start_offsets_min.sort()

    rows: list[dict[str, Any]] = []
    progress_grid = np.linspace(0.15, 0.85, checkpoints_per_trip)

    for i in range(n_trips):
        o_city, o_lat, o_lng = TAMIL_NADU_HUBS[int(origin_idx[i])]
        d_city, d_lat, d_lng = TAMIL_NADU_HUBS[int(dest_idx[i])]
        straight_km = haversine_km(o_lat, o_lng, d_lat, d_lng)
        road_km = round(straight_km * 1.18, 2)

        priority = PRIORITIES[int(rng.choice([0, 1, 2], p=[0.55, 0.30, 0.15]))]
        vehicle_class = VEHICLE_CLASSES[int(rng.integers(0, len(VEHICLE_CLASSES)))]
        gps_source = GPS_SOURCES[int(rng.choice([0, 1, 2], p=[0.55, 0.35, 0.10]))]

        sched_dispatch = base_start + timedelta(minutes=int(start_offsets_min[i]))
        dep_hr = sched_dispatch.hour
        is_peak = int((8 <= dep_hr <= 11) or (17 <= dep_hr <= 21))

        # Independent operational factors
        dispatch_slip_min = float(max(0.0, rng.exponential(8.0) if rng.random() < 0.72 else rng.uniform(25.0, 75.0)))
        rain_level = float(rng.choice([0.0, 0.5, 1.0, 1.5], p=[0.68, 0.17, 0.10, 0.05]))
        traffic_index = float(np.clip(rng.normal(1.22 if is_peak else 1.02, 0.12), 0.85, 1.65))
        breakdown = bool(rng.random() < 0.035)
        route_deviation = bool(rng.random() < 0.045)
        driver_swap = bool(rng.random() < 0.06)

        base_speed = 53.0 if priority == "CRITICAL" else 48.0 if priority == "EXPRESS" else 43.0
        if vehicle_class in {"Heavy Truck", "Container Truck"}:
            base_speed -= 3.5

        actual_speed = max(
            18.0,
            (base_speed / traffic_index) - (4.5 * rain_level) + float(rng.normal(0, 3.0)),
        )
        observed_stops = int(rng.poisson(0.6) + (1 if breakdown else 0))
        observed_stop_min = float(observed_stops * rng.uniform(10.0, 22.0) + (rng.uniform(35.0, 90.0) if breakdown else 0.0))
        deviation_km = float(rng.uniform(14.0, 32.0) if route_deviation else rng.uniform(0.0, 4.5))
        handover_delay_min = float(rng.uniform(12.0, 28.0) if driver_swap else 0.0)

        # Promised deadline based on nominal corridor expectation + small buffer
        nominal_drive_min = (road_km / base_speed) * 60.0
        promised_buffer_min = 35.0 if priority == "CRITICAL" else 45.0
        original_deadline = sched_dispatch + timedelta(minutes=nominal_drive_min + promised_buffer_min)

        # Actual duration from physical conditions (independent of GPS gap!)
        actual_drive_min = (
            ((road_km + deviation_km * 1.4) / actual_speed) * 60.0
            + dispatch_slip_min
            + observed_stop_min
            + handover_delay_min
        )
        actual_arrival = sched_dispatch + timedelta(minutes=actual_drive_min)
        is_late = int(actual_arrival > original_deadline)
        trip_id = f"SYN-{i+1:06d}"

        for cp_idx, prog in enumerate(progress_grid):
            prog_jitter = float(np.clip(prog + rng.normal(0, 0.03), 0.08, 0.92))
            elapsed_frac = prog_jitter
            cp_time = sched_dispatch + timedelta(minutes=actual_drive_min * elapsed_frac)

            # Signal loss while moving is independent of actual lateness
            has_signal_gap = bool(rng.random() < 0.24)
            gps_age_min = float(rng.uniform(16.0, 42.0) if has_signal_gap else rng.uniform(0.5, 6.0))
            gps_missing_flag = int(gps_age_min > 15.0)
            gps_freq = float(np.clip(rng.normal(2.5 if gps_missing_flag else 12.0, 1.5), 0.5, 20.0))
            accuracy_m = float(rng.uniform(40.0, 140.0) if gps_missing_flag else rng.uniform(6.0, 25.0))

            # Last known coordinates lag behind true progress when GPS is stale
            true_elapsed_at_last_fix = max(0.0, actual_drive_min * elapsed_frac - gps_age_min)
            fix_prog = float(np.clip(true_elapsed_at_last_fix / max(1.0, actual_drive_min), 0.01, prog_jitter))
            rem_km = round(road_km * (1.0 - fix_prog), 2)

            # Missing speed when GPS is absent/stale (never convert to 0!)
            if gps_age_min > 25.0 and rng.random() < 0.65:
                last_usable_speed = float("nan")
            else:
                last_usable_speed = round(float(np.clip(actual_speed + rng.normal(0, 2.5), 14.0, 72.0)), 2)

            rolling_speed = round(float(np.clip(actual_speed + rng.normal(0, 1.8), 15.0, 70.0)), 2)
            rem_actual_min = max(1.0, (actual_arrival - cp_time).total_seconds() / 60.0)
            mins_to_deadline = (original_deadline - cp_time).total_seconds() / 60.0

            rows.append(
                {
                    "trip_id": trip_id,
                    "checkpoint_idx": cp_idx,
                    "source_dataset": "SYNTHETIC_TN_FREIGHT_V2",
                    "is_simulated": True,
                    "origin_city": o_city,
                    "destination_city": d_city,
                    "corridor": f"{o_city}->{d_city}",
                    "vehicle_class": vehicle_class,
                    "priority": priority,
                    "gps_source": gps_source,
                    "scheduled_dispatch_ts": sched_dispatch.isoformat(),
                    "checkpoint_ts": cp_time.isoformat(),
                    "original_deadline_ts": original_deadline.isoformat(),
                    "actual_arrival_ts": actual_arrival.isoformat(),
                    "departure_hour": dep_hr,
                    "weekday": sched_dispatch.weekday(),
                    "is_peak_hour": is_peak,
                    "route_distance_km": road_km,
                    "remaining_distance_km": rem_km,
                    "route_progress": round(fix_prog, 4),
                    "corridor_deviation_km": round(deviation_km if prog_jitter > 0.35 else deviation_km * 0.25, 2),
                    "dispatch_slippage_min": round(dispatch_slip_min, 2),
                    "handover_count": 1 if (driver_swap and prog_jitter > 0.45) else 0,
                    "last_usable_speed_kmh": last_usable_speed,
                    "rolling_speed_kmh": rolling_speed,
                    "observed_stop_count": observed_stops if prog_jitter > 0.4 else min(1, observed_stops),
                    "observed_stop_duration_min": round(observed_stop_min * prog_jitter, 2),
                    "minutes_to_original_deadline": round(mins_to_deadline, 2),
                    "gps_age_minutes": round(gps_age_min, 2),
                    "gps_fix_frequency_per_hr": round(gps_freq, 2),
                    "gps_accuracy_meters": round(accuracy_m, 1),
                    "gps_missing_flag": gps_missing_flag,
                    "rain_level": rain_level,
                    "traffic_index": round(traffic_index, 3),
                    "is_breakdown": int(breakdown),
                    "target_remaining_minutes": round(rem_actual_min, 2),
                    "target_is_late": is_late,
                }
            )

    df = pd.DataFrame(rows)
    return df


def validate_and_clean_dataset(df: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, Any]]:
    initial_rows = len(df)
    df = df.drop_duplicates(subset=["trip_id", "checkpoint_idx"]).copy()
    dedup_removed = initial_rows - len(df)

    # Timestamp & target sanity checks
    valid_mask = (
        df["route_distance_km"] > 0
    ) & (df["remaining_distance_km"] >= 0) & (df["target_remaining_minutes"] >= 0)
    df = df[valid_mask].copy()

    # Outlier flags (do not discard genuine delays; flag extreme accuracy/speed)
    df["outlier_flag"] = (df["gps_accuracy_meters"] > 120) | (df["corridor_deviation_km"] > 25)

    report = {
        "initial_rows": initial_rows,
        "dedup_removed": dedup_removed,
        "clean_rows": len(df),
        "unique_trips": int(df["trip_id"].nunique()),
        "late_trip_rate": round(float(df.groupby("trip_id")["target_is_late"].first().mean()), 4),
        "missing_speed_rate": round(float(df["last_usable_speed_kmh"].isna().mean()), 4),
        "gps_gap_rate": round(float(df["gps_missing_flag"].mean()), 4),
        "outlier_flagged_rows": int(df["outlier_flag"].sum()),
    }
    return df, report
