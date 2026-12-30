from __future__ import annotations

import math
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.models import (
    ConsentEvent,
    Driver,
    DriverAssignment,
    GpsObservation,
    NotificationRecord,
    Shipment,
    ShipmentEvent,
)
from backend.app.rbac import AuthContext, require_company_roles


router = APIRouter(prefix="/api", tags=["GPS Tracking & Customer Visibility"])


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


class ConsentActionRequest(BaseModel):
    action: str  # GRANTED | DENIED | WITHDRAWN
    source: str = "BROWSER_GEOLOCATION"
    reason: str | None = None


class PushGpsRequest(BaseModel):
    token: str
    lat: float
    lng: float
    accuracy_meters: float = 15.0
    speed_kmh: float | None = None
    heading_deg: float | None = None
    source: str = "BROWSER_GEOLOCATION"
    event_timestamp: datetime | None = None
    is_manual_checkpoint: bool = False


class ManualCheckpointRequest(BaseModel):
    lat: float
    lng: float
    notes: str = "Manual checkpoint update"


@router.post("/driver/{token}/consent")
def record_location_consent(
    token: str,
    payload: ConsentActionRequest,
    db: Session = Depends(get_db),
):
    asg = db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == token))
    if not asg or asg.status in {"REVOKED", "REPLACED", "COMPLETED"}:
        raise HTTPException(status_code=410, detail="Assignment unavailable")
    sh = db.get(Shipment, asg.shipment_id)
    act = payload.action.upper()
    if act not in {"GRANTED", "DENIED", "WITHDRAWN"}:
        raise HTTPException(status_code=400, detail="Invalid consent action")

    asg.location_consent_granted = act == "GRANTED"
    if act in {"DENIED", "WITHDRAWN"} and sh:
        # Tracking health reflects signal loss, without fabricating movement or blaming delivery status
        sh.tracking_health = "TRACKING_UNAVAILABLE"

    db.add(
        ConsentEvent(
            organization_id=asg.organization_id,
            assignment_id=asg.id,
            driver_id=asg.driver_id,
            action=act,
            source=payload.source,
            reason=payload.reason,
        )
    )
    db.commit()
    return {
        "location_consent_granted": asg.location_consent_granted,
        "tracking_health": sh.tracking_health if sh else "UNKNOWN",
    }


@router.post("/tracking/location")
def ingest_gps_observation(payload: PushGpsRequest, db: Session = Depends(get_db)):
    asg = db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == payload.token))
    if not asg:
        raise HTTPException(status_code=404, detail="Invalid tracking token")
    if asg.status in {"REVOKED", "REPLACED", "COMPLETED"}:
        raise HTTPException(
            status_code=403,
            detail=f"Rejected update from {asg.status.lower()} assignment",
        )
    sh = db.get(Shipment, asg.shipment_id)
    if not sh or sh.status in {"DELIVERED", "CANCELLED"}:
        raise HTTPException(status_code=409, detail="Shipment already terminal")
    if not payload.is_manual_checkpoint and payload.source == "BROWSER_GEOLOCATION" and not asg.location_consent_granted:
        raise HTTPException(status_code=403, detail="Driver location consent not granted")

    now = datetime.now(timezone.utc)
    evt_ts = _as_utc(payload.event_timestamp) if payload.event_timestamp else now

    # Duplicate check
    dup = db.scalar(
        select(GpsObservation).where(
            GpsObservation.assignment_id == asg.id,
            GpsObservation.event_timestamp == evt_ts,
            GpsObservation.lat == payload.lat,
            GpsObservation.lng == payload.lng,
        )
    )
    if dup:
        return {"accepted": True, "deduplicated": True, "observation_id": dup.id}

    # Impossible jump check against latest accepted observation
    latest = db.scalar(
        select(GpsObservation)
        .where(GpsObservation.shipment_id == sh.id, GpsObservation.accepted.is_(True))
        .order_by(GpsObservation.event_timestamp.desc())
    )
    if latest:
        dt_hours = max(1e-4, abs((evt_ts - _as_utc(latest.event_timestamp)).total_seconds()) / 3600.0)
        dist_km = _haversine_km(latest.lat, latest.lng, payload.lat, payload.lng)
        if dist_km / dt_hours > 180.0 and dist_km > 15.0:
            obs = GpsObservation(
                organization_id=sh.organization_id,
                shipment_id=sh.id,
                assignment_id=asg.id,
                event_timestamp=evt_ts,
                received_at=now,
                lat=payload.lat,
                lng=payload.lng,
                accuracy_meters=payload.accuracy_meters,
                speed_kmh=payload.speed_kmh,
                heading_deg=payload.heading_deg,
                source=payload.source,
                is_manual_checkpoint=payload.is_manual_checkpoint,
                accepted=False,
                rejection_reason="IMPOSSIBLE_SPEED_JUMP",
            )
            db.add(obs)
            db.commit()
            return {"accepted": False, "reason": "IMPOSSIBLE_SPEED_JUMP", "observation_id": obs.id}

    obs = GpsObservation(
        organization_id=sh.organization_id,
        shipment_id=sh.id,
        assignment_id=asg.id,
        event_timestamp=evt_ts,
        received_at=now,
        lat=payload.lat,
        lng=payload.lng,
        accuracy_meters=payload.accuracy_meters,
        speed_kmh=payload.speed_kmh,
        heading_deg=payload.heading_deg,
        source=payload.source,
        is_manual_checkpoint=payload.is_manual_checkpoint,
        accepted=True,
    )
    db.add(obs)

    # Out-of-order protection: only update current shipment coordinates if evt_ts >= last_gps_at
    if sh.last_gps_at is None or evt_ts >= _as_utc(sh.last_gps_at):
        sh.last_lat = payload.lat
        sh.last_lng = payload.lng
        sh.last_speed_kmh = payload.speed_kmh
        sh.last_gps_at = evt_ts
        sh.tracking_health = "MANUAL_CHECKPOINT" if payload.is_manual_checkpoint else "HEALTHY"
        total_km = max(1.0, _haversine_km(sh.pickup_lat, sh.pickup_lng, sh.delivery_lat, sh.delivery_lng))
        rem_km = _haversine_km(payload.lat, payload.lng, sh.delivery_lat, sh.delivery_lng)
        sh.route_progress = round(min(0.99, max(0.02, 1.0 - (rem_km / total_km))), 3)
        if sh.status == "PICKUP_CONFIRMED":
            sh.status = "IN_TRANSIT"

    db.commit()
    return {
        "accepted": True,
        "observation_id": obs.id,
        "route_progress": sh.route_progress,
        "tracking_health": sh.tracking_health,
    }


@router.post("/shipments/{shipment_id}/manual-checkpoint")
def add_manual_checkpoint(
    shipment_id: str,
    payload: ManualCheckpointRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    sh = db.get(Shipment, shipment_id)
    if not sh or sh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Shipment not found")
    auth.ensure_warehouse_access(sh.warehouse_id)
    if not sh.active_assignment_id:
        raise HTTPException(status_code=400, detail="No active assignment for manual checkpoint")

    asg = db.get(DriverAssignment, sh.active_assignment_id)
    return ingest_gps_observation(
        PushGpsRequest(
            token=asg.tracking_token,
            lat=payload.lat,
            lng=payload.lng,
            source="MANUAL_CHECKPOINT",
            is_manual_checkpoint=True,
        ),
        db,
    )


@router.get("/tracking/{credential}")
def public_sanitized_tracking(
    credential: str,
    verify_last4: str | None = None,
    db: Session = Depends(get_db),
):
    """
    Supports opaque public_access_token OR predictable tracking_id when paired with customer_verify_last4.
    Strictly hides driver identity, phone, tokens, exact coordinates, internal notes, and risk scores.
    """
    sh = db.scalar(select(Shipment).where(Shipment.public_access_token == credential))
    if not sh:
        sh_by_id = db.scalar(select(Shipment).where(Shipment.tracking_id == credential))
        if not sh_by_id:
            raise HTTPException(status_code=404, detail="Shipment not found")
        if verify_last4 != sh_by_id.customer_verify_last4:
            return {
                "verification_required": True,
                "tracking_id": sh_by_id.tracking_id,
                "message": "Enter the last 4 digits of the recipient phone number or use your full tracking link.",
            }
        sh = sh_by_id

    approx_label = (
        f"Delivered in {sh.delivery_city}"
        if sh.status == "DELIVERED"
        else f"En route: {sh.pickup_city} corridor toward {sh.delivery_city}"
        if sh.route_progress > 0.05
        else f"At {sh.pickup_city} dispatch hub"
    )
    notifs = db.scalars(
        select(NotificationRecord)
        .where(NotificationRecord.shipment_id == sh.id)
        .order_by(NotificationRecord.created_at.desc())
        .limit(5)
    ).all()

    return {
        "verification_required": False,
        "tracking_id": sh.tracking_id,
        "status": sh.status,
        "origin_city": sh.pickup_city,
        "destination_city": sh.delivery_city,
        "route_progress": sh.route_progress,
        "approximate_location": approx_label,
        "last_updated_at": (sh.last_gps_at or sh.updated_at).isoformat(),
        "original_promised_deadline": sh.original_deadline_at.isoformat(),
        "revised_eta_at": sh.revised_eta_at.isoformat() if sh.revised_eta_at else None,
        "delay_notices": [
            {"en": n.message_en, "ta": n.message_ta, "sent_at": n.created_at.isoformat()}
            for n in notifs
        ],
    }


@router.websocket("/ws/shipments/{shipment_id}")
async def ws_shipment(websocket: WebSocket, shipment_id: str):
    await websocket.accept()
    try:
        await websocket.send_json({"channel": "shipment", "shipment_id": shipment_id, "status": "CONNECTED"})
        while True:
            msg = await websocket.receive_text()
            await websocket.send_json({"echo": msg})
    except WebSocketDisconnect:
        return


@router.websocket("/ws/track/{tracking_id}")
async def ws_public_track(websocket: WebSocket, tracking_id: str):
    await websocket.accept()
    try:
        await websocket.send_json({"channel": "public_track", "tracking_id": tracking_id, "status": "CONNECTED"})
        while True:
            msg = await websocket.receive_text()
            await websocket.send_json({"echo": msg})
    except WebSocketDisconnect:
        return
