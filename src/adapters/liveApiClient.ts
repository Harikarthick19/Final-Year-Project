const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

const TOKEN_STORAGE_KEY = "logicore_access_token";

export function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredAccessToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { orgId?: string } = {}
): Promise<T> {
  const { orgId, headers, ...rest } = options;
  const token = getStoredAccessToken();
  const mergedHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string> | undefined),
  };
  if (token) mergedHeaders.Authorization = `Bearer ${token}`;
  if (orgId) mergedHeaders["X-Organization-Id"] = orgId;

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: mergedHeaders,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(errBody.detail || `API error ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export interface MlManifest {
  status?: string;
  message?: string;
  active_version?: string;
  generated_at?: string;
  training_seconds?: number;
  seed?: number;
  dataset?: {
    unique_trips: number;
    clean_rows: number;
    late_trip_rate: number;
    missing_speed_rate: number;
    gps_gap_rate: number;
    train_trips: number;
    val_trips: number;
    test_trips: number;
  };
  regression_experiment_a?: Record<
    string,
    {
      mae_min: number;
      medae_min: number;
      mse: number;
      rmse_min: number;
      r2: number;
      interval_80_coverage?: number;
      interval_80_half_width_min?: number;
    }
  >;
  classification_experiment_b?: Record<
    string,
    {
      precision: number;
      recall: number;
      f1: number;
      accuracy: number;
      roc_auc: number;
      pr_auc: number;
      brier_score: number;
      false_alerts_per_100_ontime: number;
      mean_warning_lead_min: number;
      confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
    }
  >;
  research_comparison_experiment_d?: {
    a1_original_rules: {
      precision: number;
      recall: number;
      f1: number;
      false_alerts_per_100_ontime: number;
      mean_warning_lead_min: number;
    };
    a2_improved_rules: {
      precision: number;
      recall: number;
      f1: number;
      false_alerts_per_100_ontime: number;
      mean_warning_lead_min: number;
    };
    a3_learned_xgboost: {
      precision: number;
      recall: number;
      f1: number;
      false_alerts_per_100_ontime: number;
      mean_warning_lead_min: number;
    };
    gps_masking_curve: Array<{
      masked_minutes: number;
      a1_false_alerts_per_100: number;
      a2_false_alerts_per_100: number;
      a3_false_alerts_per_100: number;
      a1_recall: number;
      a2_recall: number;
      a3_recall: number;
      a3_eta_mae_min: number;
    }>;
    ablation_results: Array<{
      group: string;
      eta_mae_min: number;
      roc_auc: number;
      false_alerts_per_100: number;
    }>;
  };
  explainability_experiment_e?: {
    method: string;
    units: string;
    top_features: Array<{ feature: string; mean_abs_shap_minutes: number }>;
  };
}
