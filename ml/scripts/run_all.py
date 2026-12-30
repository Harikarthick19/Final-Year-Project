from __future__ import annotations

import argparse
import json

from ml.experiments.run_pipeline import run_full_ml_pipeline


def main() -> int:
    parser = argparse.ArgumentParser(description="Run LogiCore ML Experiments A–E")
    parser.add_argument("--n-trips", type=int, default=50000, help="Number of synthetic trips (default 50,000)")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--fast", action="store_true", help="Fast profile (5,000 trips)")
    args = parser.parse_args()

    trips = 5000 if args.fast else args.n_trips
    manifest = run_full_ml_pipeline(n_trips=trips, seed=args.seed, save_figures=True)
    print(json.dumps(
        {
            "version": manifest["active_version"],
            "unique_trips": manifest["dataset"]["unique_trips"],
            "training_seconds": manifest["training_seconds"],
            "regression_mae": {k: v["mae_min"] for k, v in manifest["regression_experiment_a"].items()},
            "a1_vs_a2_vs_a3": {
                "a1_false_alerts_per_100": manifest["research_comparison_experiment_d"]["a1_original_rules"]["false_alerts_per_100_ontime"],
                "a2_false_alerts_per_100": manifest["research_comparison_experiment_d"]["a2_improved_rules"]["false_alerts_per_100_ontime"],
                "a3_false_alerts_per_100": manifest["research_comparison_experiment_d"]["a3_learned_xgboost"]["false_alerts_per_100_ontime"],
                "a1_recall": manifest["research_comparison_experiment_d"]["a1_original_rules"]["recall"],
                "a2_recall": manifest["research_comparison_experiment_d"]["a2_improved_rules"]["recall"],
                "a3_recall": manifest["research_comparison_experiment_d"]["a3_learned_xgboost"]["recall"],
            },
        },
        indent=2,
    ))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
