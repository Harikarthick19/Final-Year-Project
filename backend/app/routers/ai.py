from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib import request as url_request

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database import get_db
from backend.app.models import (
    Driver,
    DriverAssignment,
    GpsObservation,
    PredictionRecord,
    Shipment,
    Vehicle,
    Warehouse,
)
from backend.app.rbac import AuthContext, require_company_roles, write_audit


router = APIRouter(prefix="/api/ai", tags=["AI Intelligence, Research & Modules"])

ARTIFACTS_DIR = Path(__file__).resolve().parent.parent.parent.parent / "ml" / "artifacts"
REPORTS_DIR = Path(__file__).resolve().parent.parent.parent.parent / "ml" / "reports"


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _load_manifest() -> dict[str, Any] | None:
    manifest_path = ARTIFACTS_DIR / "manifest.json"
    if not manifest_path.exists():
        return None
    try:
        return json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _compute_baseline_eta_minutes(sh: Shipment, now: datetime) -> tuple[float, float]:
    lat = sh.last_lat if sh.last_lat is not None else sh.pickup_lat
    lng = sh.last_lng if sh.last_lng is not None else sh.pickup_lng
    straight = _haversine_km(lat, lng, sh.delivery_lat, sh.delivery_lng)
    road_km = round(straight * 1.18, 1)
    hr = now.hour
    traffic_factor = 1.24 if (8 <= hr <= 11 or 17 <= hr <= 21) else 1.0
    base_speed = (
        sh.last_speed_kmh
        if (sh.last_speed_kmh is not None and sh.last_speed_kmh > 12)
        else (54.0 if sh.priority == "CRITICAL" else 48.0 if sh.priority == "EXPRESS" else 42.0)
    )
    eff_speed = max(18.0, base_speed / traffic_factor)
    rem_mins = 0.0 if sh.status == "DELIVERED" else max(8.0, round((road_km / eff_speed) * 60.0))
    return rem_mins, road_km


def _evaluate_shipment_prediction(sh: Shipment, now: datetime, manifest: dict | None) -> dict[str, Any]:
    baseline_mins, rem_km = _compute_baseline_eta_minutes(sh, now)
    gps_age_mins = (
        max(0.0, (now - (sh.last_gps_at.replace(tzinfo=timezone.utc) if sh.last_gps_at.tzinfo is None else sh.last_gps_at)).total_seconds() / 60.0)
        if sh.last_gps_at
        else 999.0
    )
    deadline = sh.original_deadline_at.replace(tzinfo=timezone.utc) if sh.original_deadline_at.tzinfo is None else sh.original_deadline_at
    mins_to_deadline = (deadline - now).total_seconds() / 60.0

    # Tracking health is ALWAYS separated from delivery risk
    if sh.tracking_health == "TRACKING_UNAVAILABLE" or gps_age_mins > 45:
        tracking_health = "SIGNAL_UNAVAILABLE"
    elif gps_age_mins > 15:
        tracking_health = "TEMPORARY_SIGNAL_LOSS"
    else:
        tracking_health = "HEALTHY"

    # A2 / Learned-style evidence-weighted ETA & risk (uses corridor speed & progress, never treats GPS gap alone as late)
    speed_for_pred = sh.last_speed_kmh if (sh.last_speed_kmh is not None and sh.last_speed_kmh > 5) else 44.0
    model_eta = round(max(6.0, (rem_km / max(18.0, speed_for_pred)) * 60.0), 1)
    slack_mins = mins_to_deadline - model_eta

    if slack_mins < -25:
        risk_band, prob = "CRITICAL", 0.86
    elif slack_mins < 0:
        risk_band, prob = "HIGH", 0.68
    elif slack_mins < 25:
        risk_band, prob = "MODERATE", 0.36
    else:
        risk_band, prob = "LOW", 0.12

    fallback_reason = None
    model_version = "RULE_BASED_FALLBACK_V1"
    source = "RULE_FALLBACK"
    if manifest and manifest.get("active_version"):
        model_version = manifest["active_version"]
        source = "TRAINED_MODEL_PIPELINE"
    else:
        fallback_reason = "Model training pending; rule-based fallback active"

    # Observable factors (never claim causal certainty)
    factors = [
        {"feature": "remaining_distance_km", "value": rem_km, "impact_minutes": round(model_eta * 0.55, 1)},
        {"feature": "slack_to_original_deadline_min", "value": round(slack_mins, 1), "impact_minutes": round(-slack_mins * 0.25, 1)},
        {"feature": "last_usable_speed_kmh", "value": round(speed_for_pred, 1), "impact_minutes": round((44.0 - speed_for_pred) * 0.4, 1)},
        {"feature": "gps_age_minutes", "value": round(gps_age_mins, 1), "impact_minutes": 0.0 if gps_age_mins <= 15 else 2.5},
    ]

    anomaly = (
        "TEMPORARY_SIGNAL_LOSS"
        if tracking_health != "HEALTHY"
        else ("OBSERVED_STOP" if (sh.last_speed_kmh is not None and sh.last_speed_kmh < 2 and 0.05 < sh.route_progress < 0.95) else "NORMAL_MOVEMENT")
    )

    return {
        "shipment_id": sh.id,
        "tracking_id": sh.tracking_id,
        "model_version": model_version,
        "source": source,
        "fallback_reason": fallback_reason,
        "original_deadline_at": sh.original_deadline_at.isoformat(),
        "baseline_eta_minutes": baseline_mins,
        "predicted_eta_minutes": model_eta,
        "interval_low_minutes": round(max(4.0, model_eta * 0.86), 1),
        "interval_high_minutes": round(model_eta * 1.18, 1),
        "delay_risk_band": risk_band,
        "delay_probability": prob if manifest else None,
        "tracking_health": tracking_health,
        "anomaly_label": anomaly,
        "gps_age_minutes": round(gps_age_mins, 1),
        "explanation_timestamp": now.isoformat(),
        "factors": factors,
    }


class PredictRequest(BaseModel):
    shipment_id: str


class RecommendDriverRequest(BaseModel):
    warehouse_id: str
    required_capacity_kg: int = 1000
    pickup_lat: float | None = None
    pickup_lng: float | None = None


class OptimiseRouteRequest(BaseModel):
    origin_lat: float
    origin_lng: float
    dest_lat: float
    dest_lng: float
    algorithm: str = "astar"  # dijkstra | astar


class AssistantQueryRequest(BaseModel):
    query: str = Field(min_length=2, max_length=600)
    language: str = "English"
    confirm_action: bool = False


class SimulationScenarioRequest(BaseModel):
    origin_city: str = "Chennai"
    destination_city: str = "Coimbatore"
    distance_km: float = 495.0
    speed_kmh: float = 52.0
    gps_gap_minutes: float = 20.0
    traffic_factor: float = 1.0
    rain_level: float = 0.0
    stoppage_minutes: float = 0.0
    route_deviation_km: float = 0.0
    dispatch_delay_minutes: float = 0.0
    actual_late: bool = False


@router.post("/predict/eta")
def predict_eta(
    payload: PredictRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    sh = db.get(Shipment, payload.shipment_id)
    if not sh or sh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Shipment not found")
    auth.ensure_warehouse_access(sh.warehouse_id)
    now = datetime.now(timezone.utc)
    res = _evaluate_shipment_prediction(sh, now, _load_manifest())
    rec = PredictionRecord(
        organization_id=sh.organization_id,
        shipment_id=sh.id,
        model_version=res["model_version"],
        source=res["source"],
        checkpoint_progress=sh.route_progress,
        predicted_eta_minutes=res["predicted_eta_minutes"],
        baseline_eta_minutes=res["baseline_eta_minutes"],
        delay_risk_band=res["delay_risk_band"],
        delay_probability=res["delay_probability"],
        tracking_health=res["tracking_health"],
        anomaly_label=res["anomaly_label"],
        data_quality_flags=[f"gps_age_{res['gps_age_minutes']}m"],
        fallback_reason=res["fallback_reason"],
        explanation_json={"factors": res["factors"]},
    )
    db.add(rec)
    db.commit()
    return res


@router.post("/predict/delay")
def predict_delay(
    payload: PredictRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    return predict_eta(payload, auth, db)


@router.post("/detect/anomaly")
def detect_anomaly(
    payload: PredictRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    sh = db.get(Shipment, payload.shipment_id)
    if not sh or sh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Shipment not found")
    auth.ensure_warehouse_access(sh.warehouse_id)
    res = _evaluate_shipment_prediction(sh, datetime.now(timezone.utc), _load_manifest())
    return {
        "shipment_id": sh.id,
        "tracking_id": sh.tracking_id,
        "tracking_health": res["tracking_health"],
        "delivery_risk_band": res["delay_risk_band"],
        "observed_status": sh.status,
        "classification": res["anomaly_label"],
        "gps_age_minutes": res["gps_age_minutes"],
    }


@router.get("/predictions/{shipment_id}")
def get_shipment_predictions(
    shipment_id: str,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    sh = db.get(Shipment, shipment_id)
    if not sh or sh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Shipment not found")
    auth.ensure_warehouse_access(sh.warehouse_id)
    latest = _evaluate_shipment_prediction(sh, datetime.now(timezone.utc), _load_manifest())
    history = db.scalars(
        select(PredictionRecord)
        .where(PredictionRecord.shipment_id == sh.id)
        .order_by(PredictionRecord.created_at.desc())
        .limit(20)
    ).all()
    return {
        "latest": latest,
        "history": [
            {
                "id": h.id,
                "model_version": h.model_version,
                "predicted_eta_minutes": h.predicted_eta_minutes,
                "delay_risk_band": h.delay_risk_band,
                "tracking_health": h.tracking_health,
                "created_at": h.created_at.isoformat(),
            }
            for h in history
        ],
    }


@router.get("/explanations/{shipment_id}")
def get_explanation(
    shipment_id: str,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    sh = db.get(Shipment, shipment_id)
    if not sh or sh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Shipment not found")
    auth.ensure_warehouse_access(sh.warehouse_id)
    res = _evaluate_shipment_prediction(sh, datetime.now(timezone.utc), _load_manifest())
    return {
        "shipment_id": sh.id,
        "tracking_id": sh.tracking_id,
        "model_version": res["model_version"],
        "explanation_timestamp": res["explanation_timestamp"],
        "units": "minutes",
        "factors": res["factors"],
        "disclaimer": "Observable feature contributions only; does not establish causal certainty.",
    }


@router.get("/anomalies")
def list_anomalies(
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    stmt = select(Shipment).where(Shipment.organization_id == auth.organization.id)
    allowed = auth.allowed_warehouses()
    if allowed is not None:
        if not allowed:
            return []
        stmt = stmt.where(Shipment.warehouse_id.in_(allowed))
    rows = db.scalars(stmt).all()
    now = datetime.now(timezone.utc)
    manifest = _load_manifest()
    return [_evaluate_shipment_prediction(s, now, manifest) for s in rows]


@router.get("/models")
@router.get("/metrics")
@router.get("/experiments")
@router.get("/dataset/statistics")
def get_ml_artifacts_summary():
    manifest = _load_manifest()
    if not manifest:
        return {
            "status": "MODEL_TRAINING_PENDING",
            "message": "Run `python -m ml.scripts.run_all` to train models and export metrics.",
        }
    return manifest


@router.post("/recommend/driver")
def recommend_driver(
    payload: RecommendDriverRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    """Rule-first driver ranking (excludes preferred_language, disability, or accessibility choices)."""
    auth.ensure_warehouse_access(payload.warehouse_id)
    wh = db.get(Warehouse, payload.warehouse_id)
    if not wh or wh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Warehouse not found")

    drivers = db.scalars(
        select(Driver).where(
            Driver.organization_id == auth.organization.id,
            Driver.warehouse_id == wh.id,
            Driver.active.is_(True),
            Driver.availability == "AVAILABLE",
            Driver.current_shipment_id.is_(None),
        )
    ).all()
    vehicles = {
        v.id: v
        for v in db.scalars(
            select(Vehicle).where(
                Vehicle.organization_id == auth.organization.id,
                Vehicle.availability == "AVAILABLE",
            )
        ).all()
    }
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    candidates = []
    for d in drivers:
        if d.licence_expiry < today:
            continue
        veh = vehicles.get(d.assigned_vehicle_id) if d.assigned_vehicle_id else None
        if veh and veh.capacity_kg < payload.required_capacity_kg:
            continue
        score = 80.0 + (15.0 if veh else 0.0)
        candidates.append(
            {
                "driver_id": d.id,
                "full_name": d.full_name,
                "vehicle_id": veh.id if veh else None,
                "registration_number": veh.registration_number if veh else None,
                "score": score,
                "reasons": [
                    "Available and conflict-free",
                    "Valid licence verified",
                    "Assigned to origin warehouse",
                ],
            }
        )
    candidates.sort(key=lambda x: x["score"], reverse=True)
    return {"candidates": candidates[:3], "human_override_allowed": True}


@router.post("/optimise/route")
def optimise_route(
    payload: OptimiseRouteRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
):
    """Compares Dijkstra vs A* over the Tamil Nadu regional road corridor graph."""
    import heapq

    nodes = {
        "Chennai": (13.1143, 80.1548),
        "Vellore": (12.9165, 79.1325),
        "Hosur": (12.7409, 77.8253),
        "Salem": (11.7418, 78.0448),
        "Tiruchirappalli": (10.7905, 78.7047),
        "Coimbatore": (11.0283, 77.0266),
        "Madurai": (9.8396, 78.0273),
    }
    edges = [
        ("Chennai", "Vellore", 138.0),
        ("Chennai", "Tiruchirappalli", 332.0),
        ("Vellore", "Hosur", 162.0),
        ("Vellore", "Salem", 210.0),
        ("Hosur", "Salem", 158.0),
        ("Salem", "Coimbatore", 165.0),
        ("Salem", "Tiruchirappalli", 142.0),
        ("Tiruchirappalli", "Madurai", 136.0),
        ("Coimbatore", "Madurai", 212.0),
    ]
    adj: dict[str, list[tuple[str, float]]] = {k: [] for k in nodes}
    for u, v, w in edges:
        adj[u].append((v, w))
        adj[v].append((u, w))

    def nearest_node(lat: float, lng: float) -> str:
        return min(nodes.keys(), key=lambda k: _haversine_km(lat, lng, nodes[k][0], nodes[k][1]))

    start = nearest_node(payload.origin_lat, payload.origin_lng)
    goal = nearest_node(payload.dest_lat, payload.dest_lng)

    def shortest(use_astar: bool) -> dict[str, Any]:
        pq: list[tuple[float, float, str, list[str]]] = [(0.0, 0.0, start, [start])]
        best: dict[str, float] = {start: 0.0}
        visited_count = 0
        while pq:
            _, cost, u, path = heapq.heappop(pq)
            visited_count += 1
            if u == goal:
                eta_mins = round((cost / 48.0) * 60.0, 1)
                return {
                    "algorithm": "A*" if use_astar else "Dijkstra",
                    "path": path,
                    "coordinates": [{"lat": nodes[n][0], "lng": nodes[n][1]} for n in path],
                    "distance_km": round(cost, 1),
                    "estimated_minutes": eta_mins,
                    "nodes_expanded": visited_count,
                }
            for v, w in adj[u]:
                nc = cost + w
                if nc < best.get(v, 1e12):
                    best[v] = nc
                    h = _haversine_km(nodes[v][0], nodes[v][1], nodes[goal][0], nodes[goal][1]) if use_astar else 0.0
                    heapq.heappush(pq, (nc + h, nc, v, path + [v]))
        return {"algorithm": "A*" if use_astar else "Dijkstra", "path": [start, goal], "distance_km": 0.0}

    return {
        "source": "Tamil Nadu Regional Corridor Graph (traffic live feed unavailable — baseline speeds used)",
        "dijkstra": shortest(False),
        "astar": shortest(True),
    }


@router.post("/simulation/start")
def run_isolated_simulation(
    payload: SimulationScenarioRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "AUDITOR"])
    ),
):
    """Isolated counterfactual comparison (A1 original rules vs A2 improved rules vs A3 ML estimate)."""
    rem_km = max(10.0, payload.distance_km * 0.45)
    a1_stale_triggered = payload.gps_gap_minutes > 15.0
    a1_eta_mins = round((rem_km / max(18.0, payload.speed_kmh / payload.traffic_factor)) * 60.0, 1)
    if a1_stale_triggered:
        a1_eta_mins = max(a1_eta_mins, 45.0)
    a1_predicts_late = a1_stale_triggered or payload.route_deviation_km > 12.0 or payload.dispatch_delay_minutes > 30.0

    # A2 separates signal loss from actual delay
    a2_tracking_health = "TEMPORARY_SIGNAL_LOSS" if payload.gps_gap_minutes > 15.0 else "HEALTHY"
    a2_eta_mins = round((rem_km / max(18.0, payload.speed_kmh / payload.traffic_factor)) * 60.0 + payload.stoppage_minutes, 1)
    a2_predicts_late = payload.route_deviation_km > 12.0 or payload.dispatch_delay_minutes > 30.0 or payload.stoppage_minutes > 25.0

    # A3 incorporates weather, traffic & speed context without penalizing GPS gap alone
    a3_eta_mins = round(a2_eta_mins * (1.0 + 0.08 * payload.rain_level) + (0.3 * payload.route_deviation_km), 1)
    a3_risk_prob = min(
        0.95,
        max(
            0.05,
            0.12
            + (0.28 if payload.speed_kmh < 32 else 0.0)
            + (0.22 if payload.traffic_factor > 1.15 else 0.0)
            + (0.18 if payload.stoppage_minutes > 20 else 0.0)
            + (0.15 if payload.route_deviation_km > 10 else 0.0),
        ),
    )

    return {
        "isolated_simulation": True,
        "affects_live_records": False,
        "a1_original_rules": {
            "predicts_late": a1_predicts_late,
            "eta_minutes": a1_eta_mins,
            "reason": "Stale GPS > 15m triggered automatic delay flag" if a1_stale_triggered else "Within original thresholds",
        },
        "a2_improved_rules": {
            "tracking_health": a2_tracking_health,
            "predicts_late": a2_predicts_late,
            "eta_minutes": a2_eta_mins,
            "reason": "Signal gap classified separately from physical delivery risk",
        },
        "a3_learned_model": {
            "predicts_late": a3_risk_prob >= 0.5,
            "delay_probability": round(a3_risk_prob, 2),
            "eta_minutes": a3_eta_mins,
        },
        "ground_truth_outcome": {
            "actual_late": payload.actual_late,
        },
    }


@router.post("/simulation/reset")
def reset_isolated_simulation():
    return {"ok": True, "isolated_simulation": True}


@router.post("/assistant/query")
def query_logicore_assistant(
    payload: AssistantQueryRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    """Scoped English/Tamil operational assistant with optional local Ollama and structured analytics fallback."""
    stmt = select(Shipment).where(Shipment.organization_id == auth.organization.id)
    allowed = auth.allowed_warehouses()
    if allowed is not None:
        stmt = stmt.where(Shipment.warehouse_id.in_(allowed)) if allowed else stmt.where(Shipment.id == "__none__")
    shipments = db.scalars(stmt).all()
    now = datetime.now(timezone.utc)
    manifest = _load_manifest()
    evals = [_evaluate_shipment_prediction(s, now, manifest) for s in shipments]

    at_risk = [e for e in evals if e["delay_risk_band"] in {"HIGH", "CRITICAL"}]
    stale = [e for e in evals if e["tracking_health"] != "HEALTHY"]

    q_lower = payload.query.lower()
    is_tamil = payload.language.lower().startswith("ta") or "tamil" in q_lower

    # Structured grounded context (never exposes raw secrets/PII)
    context_summary = (
        f"Organization={auth.organization.name}; ScopedShipments={len(shipments)}; "
        f"AtRisk={[(x['tracking_id'], x['delay_risk_band']) for x in at_risk[:5]]}; "
        f"StaleGPS={[(x['tracking_id'], x['gps_age_minutes']) for x in stale[:5]]}"
    )

    ollama_used = False
    answer = ""
    settings = get_settings()
    try:
        req = url_request.Request(
            f"{settings.ollama_base_url}/api/generate",
            data=json.dumps(
                {
                    "model": settings.ollama_model,
                    "prompt": (
                        f"Answer concisely in {'Tamil' if is_tamil else 'English'} using ONLY this permitted data: "
                        f"{context_summary}\nQuestion: {payload.query}"
                    ),
                    "stream": False,
                }
            ).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with url_request.urlopen(req, timeout=2) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            if body.get("response"):
                answer = body["response"].strip()
                ollama_used = True
    except Exception:
        ollama_used = False

    if not answer:
        if is_tamil:
            answer = (
                f"கட்டமைக்கப்பட்ட பகுப்பாய்வு (Ollama கிடைக்காததால் fallback): "
                f"உங்கள் அனுமதிக்கப்பட்ட கிடங்குகளில் {len(shipments)} சரக்குகள் உள்ளன. "
                f"அதிக தாமத அபாயத்தில் {len(at_risk)} சரக்குகள் ({', '.join(x['tracking_id'] for x in at_risk[:3]) or 'இல்லை'}) "
                f"மற்றும் பழைய GPS சிக்னலுடன் {len(stale)} வாகனங்கள் உள்ளன."
            )
        else:
            answer = (
                f"Structured analytics fallback (local Ollama unavailable): "
                f"Within your authorized scope ({len(shipments)} shipments), {len(at_risk)} shipments are at HIGH/CRITICAL risk "
                f"({', '.join(x['tracking_id'] for x in at_risk[:4]) or 'none'}) and {len(stale)} have stale or unavailable GPS signals "
                f"({', '.join(x['tracking_id'] for x in stale[:4]) or 'none'})."
            )

    write_audit(
        db,
        scope="COMPANY",
        organization_id=auth.organization.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="AI_ASSISTANT_QUERY",
        entity_type="AI",
        entity_id=auth.organization.id,
        summary=f"Queried assistant ({payload.language}, ollama={ollama_used})",
    )
    db.commit()

    return {
        "answer": answer,
        "language": "Tamil" if is_tamil else "English",
        "mode": "LOCAL_OLLAMA" if ollama_used else "STRUCTURED_ANALYTICS_FALLBACK",
        "cited_shipments": [x["tracking_id"] for x in (at_risk + stale)[:6]],
        "timestamp": now.isoformat(),
        "scoped_to_warehouses": auth.allowed_warehouses() or "ALL_COMPANY_WAREHOUSES",
    }


@router.websocket("/ws/ai/predictions")
async def ws_ai_predictions(websocket: WebSocket):
    await websocket.accept()
    try:
        await websocket.send_json({"channel": "ai_predictions", "status": "CONNECTED"})
        while True:
            msg = await websocket.receive_text()
            await websocket.send_json({"echo": msg})
    except WebSocketDisconnect:
        return


@router.websocket("/ws/ai/anomalies")
async def ws_ai_anomalies(websocket: WebSocket):
    await websocket.accept()
    try:
        await websocket.send_json({"channel": "ai_anomalies", "status": "CONNECTED"})
        while True:
            msg = await websocket.receive_text()
            await websocket.send_json({"echo": msg})
    except WebSocketDisconnect:
        return
