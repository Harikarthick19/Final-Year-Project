from __future__ import annotations

import asyncio
import hmac
import io
import os
import secrets
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from typing import Any

import qrcode
import qrcode.image.svg
from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database import SessionLocal, get_db
from backend.app.models import (
    ConsentEvent,
    Driver,
    DriverAssignment,
    DriverDevice,
    DriverPairingToken,
    Organization,
    PushSubscriptionRecord,
    Shipment,
    ShipmentEvent,
    Vehicle,
    VerificationChallenge,
    VoiceCallEvent,
    VoiceCallSession,
    Warehouse,
)
from backend.app.rbac import AuthContext, require_company_roles, write_audit
from backend.app.routers.tracking import PushGpsRequest, ingest_gps_observation
from backend.app.routers.verification import (
    SUPPORTED_LANGUAGES,
    _activate_handover_if_applicable,
    _invalidate_pending_challenges,
)
from backend.app.security import (
    generate_numeric_otp,
    generate_opaque_token,
    hash_secret_token,
)
from backend.app.webpush_utils import get_vapid_public_key, send_web_push


router = APIRouter(tags=["LogiCore Voice Connect"])

# In-memory ephemerally cached demo pickup code for MacBook Warehouse Verification Screen ONLY.
# Never written in plaintext to SQLite, logs, or driver endpoints.
_DEMO_WAREHOUSE_CODES: dict[str, tuple[str, datetime]] = {}
_LIVE_DEVICE_GPS: dict[str, dict[str, Any]] = {}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _mask_mobile(phone: str | None) -> str:
    if not phone:
        return "+91 98XXX XX000"
    digits = [c for c in phone if c.isdigit()]
    if len(digits) < 4:
        return phone
    tail = "".join(digits[-4:])
    return f"+91 {''.join(digits[2:4]) if len(digits) >= 12 else ''.join(digits[:2])}XXX X{tail}"


def _build_qr_svg(data_url: str) -> str:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(data_url)
    qr.make(fit=True)
    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    return buf.getvalue().decode("utf-8")


def _record_call_event(
    db: Session,
    *,
    organization_id: str,
    driver_id: str,
    event_type: str,
    call_id: str | None = None,
    shipment_id: str | None = None,
    device_id: str | None = None,
    assignment_id: str | None = None,
    payload: dict[str, Any] | None = None,
) -> VoiceCallEvent:
    evt = VoiceCallEvent(
        call_id=call_id,
        organization_id=organization_id,
        shipment_id=shipment_id,
        driver_id=driver_id,
        device_id=device_id,
        assignment_id=assignment_id,
        event_type=event_type,
        payload_json=payload or {},
    )
    db.add(evt)
    return evt


def _serialize_call(
    call: VoiceCallSession,
    *,
    include_demo_code: bool = False,
) -> dict[str, Any]:
    now = _utcnow()
    end_ref = _as_utc(call.ended_at) or now
    start_ref = _as_utc(call.answered_at) or _as_utc(call.initiated_at) or now
    duration_sec = max(0, int((end_ref - start_ref).total_seconds())) if call.answered_at else 0

    demo_code = None
    if include_demo_code and call.id in _DEMO_WAREHOUSE_CODES:
        cached_code, exp_at = _DEMO_WAREHOUSE_CODES[call.id]
        if exp_at > now:
            demo_code = cached_code
        else:
            _DEMO_WAREHOUSE_CODES.pop(call.id, None)

    return {
        "call_id": call.id,
        "organization_id": call.organization_id,
        "shipment_id": call.shipment_id,
        "assignment_id": call.assignment_id,
        "driver_id": call.driver_id,
        "device_id": call.device_id,
        "shipment_tracking_id": call.shipment_tracking_id,
        "driver_name": call.driver_name,
        "driver_mobile_masked": call.driver_mobile_masked,
        "vehicle_reg": call.vehicle_reg,
        "pickup_city": call.pickup_city,
        "pickup_warehouse": call.pickup_warehouse,
        "delivery_city": call.delivery_city,
        "language": call.language,
        "is_test_call": call.is_test_call,
        "status": call.status,
        "pickup_attempts": call.pickup_attempts,
        "pickup_max_attempts": call.pickup_max_attempts,
        "attempts_remaining": max(0, call.pickup_max_attempts - call.pickup_attempts),
        "pickup_code_expires_at": call.pickup_code_expires_at.isoformat() if call.pickup_code_expires_at else None,
        "pickup_verified_at": call.pickup_verified_at.isoformat() if call.pickup_verified_at else None,
        "pickup_confirmed": call.pickup_confirmed,
        "initiated_at": call.initiated_at.isoformat(),
        "ringing_at": call.ringing_at.isoformat() if call.ringing_at else None,
        "answered_at": call.answered_at.isoformat() if call.answered_at else None,
        "ended_at": call.ended_at.isoformat() if call.ended_at else None,
        "expires_at": call.expires_at.isoformat(),
        "duration_seconds": duration_sec,
        "failure_reason": call.failure_reason,
        "warehouse_demo_pickup_code": demo_code,
    }


def _compute_device_connection_state(
    device: DriverDevice | None,
    has_active_ws: bool,
) -> str:
    if not device or device.status == "REVOKED":
        return "NOT_PAIRED"
    now = _utcnow()
    exp = _as_utc(device.session_expires_at)
    if exp and exp <= now:
        return "OFFLINE"
    if has_active_ws:
        return "CONNECTED"
    last_hb = _as_utc(device.last_heartbeat_at)
    if not last_hb:
        return "OFFLINE"
    age = (now - last_hb).total_seconds()
    if age <= 20:
        return "CONNECTED"
    if age <= 50:
        return "RECONNECTING"
    return "OFFLINE"


class VoiceConnectHub:
    """In-memory real-time WebSocket broker scoped strictly by organization & driver device."""

    def __init__(self) -> None:
        self._driver_sockets: dict[str, WebSocket] = {}
        self._driver_meta: dict[str, tuple[str, str]] = {}  # device_id -> (org_id, driver_id)
        self._admin_sockets: dict[str, set[WebSocket]] = {}  # org_id -> set[WebSocket]
        self._lock = asyncio.Lock()

    async def register_driver(
        self,
        device_id: str,
        org_id: str,
        driver_id: str,
        ws: WebSocket,
    ) -> None:
        async with self._lock:
            old = self._driver_sockets.get(device_id)
            if old and old is not ws:
                with suppress(Exception):
                    await old.close(code=4001, reason="Replaced by newer connection")
            self._driver_sockets[device_id] = ws
            self._driver_meta[device_id] = (org_id, driver_id)

    async def unregister_driver(self, device_id: str, ws: WebSocket) -> None:
        async with self._lock:
            if self._driver_sockets.get(device_id) is ws:
                self._driver_sockets.pop(device_id, None)
                self._driver_meta.pop(device_id, None)

    async def disconnect_driver_device(
        self,
        device_id: str,
        reason: str = "REVOKED",
        code: int = 4003,
    ) -> None:
        async with self._lock:
            ws = self._driver_sockets.pop(device_id, None)
            self._driver_meta.pop(device_id, None)
        if ws:
            with suppress(Exception):
                await ws.send_json({"type": "device:revoked", "reason": reason})
                await ws.close(code=code, reason=reason)

    def has_driver_socket(self, device_id: str | None) -> bool:
        return bool(device_id and device_id in self._driver_sockets)

    async def send_to_driver(self, device_id: str, payload: dict[str, Any]) -> bool:
        async with self._lock:
            ws = self._driver_sockets.get(device_id)
        if not ws:
            return False
        try:
            await ws.send_json(payload)
            return True
        except Exception:
            await self.unregister_driver(device_id, ws)
            return False

    async def register_admin(self, org_id: str, ws: WebSocket) -> None:
        async with self._lock:
            self._admin_sockets.setdefault(org_id, set()).add(ws)

    async def unregister_admin(self, org_id: str, ws: WebSocket) -> None:
        async with self._lock:
            bucket = self._admin_sockets.get(org_id)
            if bucket:
                bucket.discard(ws)

    async def broadcast_to_admins(self, org_id: str, payload: dict[str, Any]) -> None:
        async with self._lock:
            targets = list(self._admin_sockets.get(org_id, set()))
        stale: list[WebSocket] = []
        for ws in targets:
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        if stale:
            async with self._lock:
                bucket = self._admin_sockets.get(org_id)
                if bucket:
                    for ws in stale:
                        bucket.discard(ws)


hub = VoiceConnectHub()


async def sweep_expired_calls_and_heartbeats() -> None:
    """Expires unanswered calls after 45s and detects heartbeat disconnections."""
    now = _utcnow()
    with SessionLocal() as db:
        ringing_calls = db.scalars(
            select(VoiceCallSession).where(
                VoiceCallSession.status.in_(["INITIALISING", "CONNECTING", "RINGING"])
            )
        ).all()
        for call in ringing_calls:
            exp = _as_utc(call.expires_at)
            if exp and exp <= now:
                call.status = "MISSED" if call.status == "RINGING" else "EXPIRED"
                call.ended_at = now
                call.failure_reason = "Unanswered call expired after 45 seconds"
                _DEMO_WAREHOUSE_CODES.pop(call.id, None)
                _record_call_event(
                    db,
                    call_id=call.id,
                    organization_id=call.organization_id,
                    shipment_id=call.shipment_id,
                    driver_id=call.driver_id,
                    device_id=call.device_id,
                    assignment_id=call.assignment_id,
                    event_type="call:missed" if call.status == "MISSED" else "call:ended",
                    payload={"reason": call.failure_reason},
                )
                db.commit()
                await hub.send_to_driver(
                    call.device_id,
                    {"type": "call:missed", "call_id": call.id, "status": call.status},
                )
                await hub.broadcast_to_admins(
                    call.organization_id,
                    {"type": "call:update", "call": _serialize_call(call, include_demo_code=True)},
                )

        active_devices = db.scalars(
            select(DriverDevice).where(DriverDevice.status.in_(["CONNECTED", "RECONNECTING"]))
        ).all()
        for dev in active_devices:
            if hub.has_driver_socket(dev.id):
                continue
            last_hb = _as_utc(dev.last_heartbeat_at)
            if not last_hb:
                continue
            age = (now - last_hb).total_seconds()
            next_state = "CONNECTED" if age <= 20 else "RECONNECTING" if age <= 50 else "OFFLINE"
            if next_state != dev.status:
                dev.status = next_state
                if next_state == "OFFLINE":
                    dev.disconnected_at = now
                    _record_call_event(
                        db,
                        organization_id=dev.organization_id,
                        driver_id=dev.driver_id,
                        device_id=dev.id,
                        event_type="driver:disconnected",
                        payload={"reason": "heartbeat_timeout"},
                    )
                db.commit()
                await hub.broadcast_to_admins(
                    dev.organization_id,
                    {
                        "type": "driver:status",
                        "driver_id": dev.driver_id,
                        "device_id": dev.id,
                        "connection_status": dev.status,
                    },
                )


async def voice_watchdog_loop() -> None:
    while True:
        try:
            await sweep_expired_calls_and_heartbeats()
        except Exception:
            pass
        await asyncio.sleep(2.0)


# ---------------------------------------------------------------------------
# Request / Response Schemas & Context Synchronization Helpers
# ---------------------------------------------------------------------------


class DriverSnapshot(BaseModel):
    id: str
    full_name: str
    mobile: str | None = None
    preferred_language: str = "English"
    licence_number: str = "TN-01-202600001"
    licence_expiry: str = "2029-12-31"
    warehouse_id: str | None = None
    vehicle_reg: str | None = None


class ShipmentSnapshot(BaseModel):
    id: str
    tracking_id: str
    order_id: str | None = None
    warehouse_id: str | None = None
    warehouse_name: str | None = None
    customer_name: str = "Verified Customer"
    customer_mobile_masked: str = "+91 98XXX XX000"
    pickup_city: str = "Chennai"
    pickup_address: str = "Chennai Central Warehouse"
    pickup_lat: float = 13.1143
    pickup_lng: float = 80.1548
    delivery_city: str = "Coimbatore"
    delivery_address: str = "Coimbatore Hub"
    delivery_lat: float = 11.0283
    delivery_lng: float = 77.0266
    status: str = "DRIVER_ASSIGNED"
    vehicle_id: str | None = None
    vehicle_reg: str | None = None
    vehicle_type: str = "Mini Truck"


class CreatePairingRequest(BaseModel):
    driver_id: str
    mobile_base_url: str = Field(min_length=8, max_length=255)
    driver_snapshot: DriverSnapshot | None = None


class CompletePairingRequest(BaseModel):
    device_label: str = "Mobile Browser"
    preferred_language: str | None = None


class PairByCodeRequest(BaseModel):
    pairing_code: str = Field(min_length=6, max_length=12)
    device_label: str = "Mobile Browser"
    preferred_language: str | None = None


class DeviceCapabilitiesRequest(BaseModel):
    device_label: str | None = None
    preferred_language: str | None = None
    sound_enabled: bool | None = None
    notifications_enabled: bool | None = None
    gps_permission: str | None = None
    speech_voices_count: int | None = None
    available_languages: list[str] | None = None


class PushSubscribeRequest(BaseModel):
    endpoint: str
    p256dh: str
    auth: str
    user_agent: str | None = None


class PushUnsubscribeRequest(BaseModel):
    endpoint: str


class InitiateCallRequest(BaseModel):
    driver_id: str
    shipment_id: str | None = None
    language: str | None = None
    is_test_call: bool = False
    replace_existing: bool = True
    driver_snapshot: DriverSnapshot | None = None
    shipment_snapshot: ShipmentSnapshot | None = None


class KeypadPressRequest(BaseModel):
    digit: str
    language: str | None = None


class VerifyPickupCodeRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class DeviceGpsRequest(BaseModel):
    tracking_token: str | None = None
    lat: float
    lng: float
    accuracy_meters: float = 15.0
    speed_kmh: float | None = None
    heading_deg: float | None = None
    event_timestamp: datetime | None = None


class ReassignRevokeRequest(BaseModel):
    shipment_id: str
    previous_driver_id: str
    reason: str = "Driver reassigned by dispatcher"


def _ensure_warehouse_and_driver(
    db: Session,
    org: Organization,
    driver_id: str,
    snap: DriverSnapshot | None,
) -> Driver:
    drv = db.get(Driver, driver_id)
    if drv and drv.organization_id == org.id:
        if snap:
            drv.full_name = snap.full_name
            if snap.mobile:
                drv.mobile = snap.mobile
            if snap.preferred_language in SUPPORTED_LANGUAGES:
                drv.preferred_language = snap.preferred_language
        return drv

    if not snap:
        raise HTTPException(status_code=404, detail="Driver not found")

    wh = None
    if snap.warehouse_id:
        wh = db.get(Warehouse, snap.warehouse_id)
    if not wh:
        wh = db.scalar(select(Warehouse).where(Warehouse.organization_id == org.id))
    if not wh:
        wh = Warehouse(
            id=snap.warehouse_id or "WH-CHN-01",
            organization_id=org.id,
            code="CHN-AMB",
            name="Chennai Ambattur Central Hub",
            address="Ambattur Industrial Estate, Chennai",
            city="Chennai",
            lat=13.1143,
            lng=80.1548,
        )
        db.add(wh)
        db.flush()

    drv = Driver(
        id=snap.id,
        organization_id=org.id,
        warehouse_id=wh.id,
        full_name=snap.full_name.strip(),
        mobile=snap.mobile,
        licence_number=snap.licence_number,
        licence_expiry=snap.licence_expiry,
        preferred_language=snap.preferred_language if snap.preferred_language in SUPPORTED_LANGUAGES else "English",
    )
    db.add(drv)
    db.flush()
    return drv


def _ensure_shipment_and_assignment(
    db: Session,
    *,
    org: Organization,
    driver: Driver,
    actor_id: str,
    shipment_id: str | None,
    snap: ShipmentSnapshot | None,
    is_test_call: bool,
) -> tuple[Shipment | None, DriverAssignment | None, str]:
    if is_test_call and not shipment_id and not snap:
        veh = db.get(Vehicle, driver.assigned_vehicle_id) if driver.assigned_vehicle_id else None
        return None, None, (veh.registration_number if veh else "TN 01 AB 1234")

    sh = db.get(Shipment, shipment_id) if shipment_id else None
    if not sh and snap:
        sh = db.scalar(select(Shipment).where(Shipment.tracking_id == snap.tracking_id))
    if sh and sh.organization_id != org.id:
        raise HTTPException(status_code=403, detail="Cross-organization access denied")

    if not sh:
        if not snap:
            raise HTTPException(status_code=404, detail="Shipment not found")
        wh = db.get(Warehouse, snap.warehouse_id) if snap.warehouse_id else None
        if not wh:
            wh = db.scalar(select(Warehouse).where(Warehouse.organization_id == org.id))
        if not wh:
            wh = Warehouse(
                id=snap.warehouse_id or "WH-CHN-01",
                organization_id=org.id,
                code="CHN-AMB",
                name=snap.warehouse_name or "Chennai Central Warehouse",
                address=snap.pickup_address,
                city=snap.pickup_city,
                lat=snap.pickup_lat,
                lng=snap.pickup_lng,
            )
            db.add(wh)
            db.flush()
        now = _utcnow()
        sh = Shipment(
            id=snap.id,
            organization_id=org.id,
            warehouse_id=wh.id,
            order_id=snap.order_id or f"ORD-{snap.tracking_id}",
            tracking_id=snap.tracking_id,
            public_access_token=generate_opaque_token(18),
            customer_name=snap.customer_name,
            customer_mobile_masked=snap.customer_mobile_masked,
            pickup_city=snap.pickup_city,
            pickup_address=snap.pickup_address,
            pickup_lat=snap.pickup_lat,
            pickup_lng=snap.pickup_lng,
            delivery_city=snap.delivery_city,
            delivery_address=snap.delivery_address,
            delivery_lat=snap.delivery_lat,
            delivery_lng=snap.delivery_lng,
            status=snap.status,
            scheduled_dispatch_at=now,
            original_deadline_at=now + timedelta(hours=6),
            assigned_driver_id=driver.id,
            assigned_vehicle_id=snap.vehicle_id,
        )
        db.add(sh)
        db.flush()

    veh_reg = (snap.vehicle_reg if snap and snap.vehicle_reg else None) or "TN 01 AB 1234"
    veh = db.get(Vehicle, snap.vehicle_id) if snap and snap.vehicle_id else None
    if not veh:
        veh = db.scalar(
            select(Vehicle).where(
                Vehicle.organization_id == org.id,
                Vehicle.registration_number == veh_reg,
            )
        )
    if not veh:
        veh = Vehicle(
            id=(snap.vehicle_id if snap and snap.vehicle_id else f"veh_{driver.id}"),
            organization_id=org.id,
            warehouse_id=sh.warehouse_id,
            registration_number=veh_reg,
            vehicle_type=snap.vehicle_type if snap else "Mini Truck",
            assigned_driver_id=driver.id,
        )
        db.add(veh)
        db.flush()

    asg = db.scalar(
        select(DriverAssignment)
        .where(
            DriverAssignment.shipment_id == sh.id,
            DriverAssignment.driver_id == driver.id,
            DriverAssignment.status.in_(["PENDING_VERIFICATION", "ACTIVE", "PENDING_HANDOVER"]),
        )
        .order_by(DriverAssignment.assigned_at.desc())
    )
    if not asg:
        asg = DriverAssignment(
            organization_id=org.id,
            shipment_id=sh.id,
            driver_id=driver.id,
            vehicle_id=veh.id,
            status="PENDING_VERIFICATION",
            tracking_token=generate_opaque_token(20),
            tracking_token_expires_at=_utcnow() + timedelta(seconds=get_settings().tracking_link_ttl_seconds),
            assigned_by_user_id=actor_id,
        )
        db.add(asg)
        db.flush()
        sh.active_assignment_id = asg.id
        sh.assigned_driver_id = driver.id
        sh.assigned_vehicle_id = veh.id

    return sh, asg, veh.registration_number


def _require_driver_device(
    db: Session = Depends(get_db),
    authorization: str | None = Header(default=None),
) -> DriverDevice:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Driver device authentication required")
    raw_token = authorization.split(" ", 1)[1].strip()
    token_hash = hash_secret_token(raw_token)
    dev = db.scalar(
        select(DriverDevice).where(DriverDevice.session_token_hash == token_hash)
    )
    if not dev or dev.status == "REVOKED":
        raise HTTPException(status_code=401, detail="Driver device session invalid or revoked")
    exp = _as_utc(dev.session_expires_at)
    if exp and exp <= _utcnow():
        dev.status = "OFFLINE"
        db.commit()
        raise HTTPException(status_code=401, detail="Driver device session expired — re-pair required")
    return dev


def _validate_mobile_base_url(base_url: str) -> str:
    cleaned = base_url.strip().rstrip("/")
    allow_localhost = os.getenv("ALLOW_LOCALHOST_PAIRING_TEST", "false").lower() == "true"
    lowered = cleaned.lower()
    if not allow_localhost and ("localhost" in lowered or "127.0.0.1" in lowered or "0.0.0.0" in lowered):
        raise HTTPException(
            status_code=400,
            detail="Driver pairing URL must use LAN IP or HTTPS domain, never localhost/127.0.0.1",
        )
    if not (lowered.startswith("http://") or lowered.startswith("https://")):
        raise HTTPException(status_code=400, detail="Invalid mobile_base_url scheme")
    return cleaned


# ---------------------------------------------------------------------------
# Public Key & Admin Pairing / Status / Calling Endpoints
# ---------------------------------------------------------------------------


@router.get("/api/voice-connect/vapid-public-key")
def voice_connect_vapid_key() -> dict[str, str]:
    return {"public_key": get_vapid_public_key()}


@router.post("/api/voice-connect/pairing/create")
async def create_driver_pairing(
    payload: CreatePairingRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    mobile_base = _validate_mobile_base_url(payload.mobile_base_url)
    drv = _ensure_warehouse_and_driver(db, auth.organization, payload.driver_id, payload.driver_snapshot)
    settings = get_settings()
    now = _utcnow()

    # Expire stale pending pairing tokens (>15 min) while preserving recent single-use codes
    old_tokens = db.scalars(
        select(DriverPairingToken).where(
            DriverPairingToken.driver_id == drv.id,
            DriverPairingToken.status == "PENDING",
        )
    ).all()
    for t in old_tokens:
        exp_t = _as_utc(t.expires_at)
        if exp_t and exp_t <= now:
            t.status = "EXPIRED"

    raw_token = generate_opaque_token(24)
    short_code = generate_numeric_otp(6)
    veh_reg = (
        payload.driver_snapshot.vehicle_reg
        if payload.driver_snapshot and payload.driver_snapshot.vehicle_reg
        else None
    )
    if not veh_reg and drv.assigned_vehicle_id:
        veh = db.get(Vehicle, drv.assigned_vehicle_id)
        veh_reg = veh.registration_number if veh else None

    rec = DriverPairingToken(
        organization_id=auth.organization.id,
        driver_id=drv.id,
        token_hash=hash_secret_token(raw_token),
        short_code_hash=hash_secret_token(short_code),
        preferred_language=drv.preferred_language,
        vehicle_reg=veh_reg or "TN 01 AB 1234",
        status="PENDING",
        created_by_user_id=auth.user.id,
        expires_at=now + timedelta(seconds=settings.pairing_ttl_seconds),
    )
    db.add(rec)
    write_audit(
        db,
        scope="COMPANY",
        organization_id=auth.organization.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="DRIVER_PAIRING_CREATED",
        entity_type="DRIVER",
        entity_id=drv.id,
        summary=f"Generated single-use Voice Connect QR & pairing code for {drv.full_name}",
    )
    db.commit()

    pairing_url = f"{mobile_base}/driver/connect/{raw_token}"
    return {
        "pairing_id": rec.id,
        "driver_id": drv.id,
        "driver_name": drv.full_name,
        "pairing_token": raw_token,
        "pairing_code": short_code,
        "pairing_url": pairing_url,
        "qr_svg": _build_qr_svg(pairing_url),
        "expires_at": rec.expires_at.isoformat(),
    }


@router.get("/api/voice-connect/drivers/status")
def list_driver_device_statuses(
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    drivers = db.scalars(
        select(Driver).where(Driver.organization_id == auth.organization.id)
    ).all()
    devices = db.scalars(
        select(DriverDevice)
        .where(DriverDevice.organization_id == auth.organization.id)
        .order_by(DriverDevice.updated_at.desc())
    ).all()
    latest_by_driver: dict[str, DriverDevice] = {}
    for dev in devices:
        if dev.driver_id not in latest_by_driver and dev.status != "REVOKED":
            latest_by_driver[dev.driver_id] = dev

    recent_calls = db.scalars(
        select(VoiceCallSession)
        .where(VoiceCallSession.organization_id == auth.organization.id)
        .order_by(VoiceCallSession.initiated_at.desc())
        .limit(30)
    ).all()

    driver_rows = []
    for drv in drivers:
        dev = latest_by_driver.get(drv.id)
        ws_live = hub.has_driver_socket(dev.id if dev else None)
        conn_state = _compute_device_connection_state(dev, ws_live)
        driver_rows.append(
            {
                "driver_id": drv.id,
                "full_name": drv.full_name,
                "masked_mobile": _mask_mobile(drv.mobile),
                "preferred_language": dev.preferred_language if dev else drv.preferred_language,
                "device_id": dev.id if dev else None,
                "device_label": dev.device_label if dev else None,
                "connection_status": conn_state,
                "ws_connected": ws_live,
                "sound_enabled": bool(dev.sound_enabled) if dev else False,
                "notifications_enabled": bool(dev.notifications_enabled) if dev else False,
                "gps_permission": dev.gps_permission if dev else "UNKNOWN",
                "speech_voices_count": dev.speech_voices_count if dev else 0,
                "last_heartbeat_at": dev.last_heartbeat_at.isoformat() if dev else None,
                "last_gps": _LIVE_DEVICE_GPS.get(drv.id),
            }
        )

    return {
        "drivers": driver_rows,
        "calls": [_serialize_call(c, include_demo_code=True) for c in recent_calls],
    }


@router.post("/api/voice-connect/devices/{driver_id}/disconnect")
async def disconnect_driver_device_admin(
    driver_id: str,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    devices = db.scalars(
        select(DriverDevice).where(
            DriverDevice.organization_id == auth.organization.id,
            DriverDevice.driver_id == driver_id,
            DriverDevice.status != "REVOKED",
        )
    ).all()
    for dev in devices:
        dev.status = "REVOKED"
        dev.disconnected_at = _utcnow()
        _record_call_event(
            db,
            organization_id=auth.organization.id,
            driver_id=driver_id,
            device_id=dev.id,
            event_type="driver:disconnected",
            payload={"reason": "admin_disconnected"},
        )
        await hub.disconnect_driver_device(dev.id, reason="Disconnected by dispatch admin")
    db.commit()
    await hub.broadcast_to_admins(
        auth.organization.id,
        {"type": "driver:status", "driver_id": driver_id, "connection_status": "NOT_PAIRED"},
    )
    return {"ok": True, "driver_id": driver_id, "connection_status": "NOT_PAIRED"}


@router.post("/api/voice-connect/calls/initiate")
async def initiate_driver_call(
    payload: InitiateCallRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    drv = _ensure_warehouse_and_driver(db, auth.organization, payload.driver_id, payload.driver_snapshot)
    dev = db.scalar(
        select(DriverDevice)
        .where(
            DriverDevice.organization_id == auth.organization.id,
            DriverDevice.driver_id == drv.id,
            DriverDevice.status != "REVOKED",
        )
        .order_by(DriverDevice.connected_at.desc())
    )
    if not dev:
        raise HTTPException(
            status_code=409,
            detail="Driver mobile device is not paired. Generate a QR code and pair the phone first.",
        )

    ws_live = hub.has_driver_socket(dev.id)
    conn_state = _compute_device_connection_state(dev, ws_live)
    active_push_subs = db.scalars(
        select(PushSubscriptionRecord).where(
            PushSubscriptionRecord.device_id == dev.id,
            PushSubscriptionRecord.active.is_(True),
        )
    ).all()

    if conn_state == "OFFLINE" and not active_push_subs:
        raise HTTPException(
            status_code=409,
            detail="Paired driver device is OFFLINE and has no background push subscription.",
        )

    # Prevent duplicate/overlapping calls
    existing_calls = db.scalars(
        select(VoiceCallSession).where(
            VoiceCallSession.driver_id == drv.id,
            VoiceCallSession.status.in_(
                ["INITIALISING", "CONNECTING", "RINGING", "ANSWERED", "AWAITING_DRIVER_RESPONSE", "AWAITING_PICKUP_CODE", "VERIFYING"]
            ),
        )
    ).all()
    if existing_calls and not payload.replace_existing:
        raise HTTPException(status_code=409, detail="An active call is already in progress for this driver")
    now = _utcnow()
    for prev in existing_calls:
        prev.status = "CANCELLED"
        prev.ended_at = now
        prev.failure_reason = "Superseded by new call attempt"
        _DEMO_WAREHOUSE_CODES.pop(prev.id, None)
        await hub.send_to_driver(
            prev.device_id,
            {"type": "call:cancelled", "call_id": prev.id, "reason": prev.failure_reason},
        )

    sh, asg, veh_reg = _ensure_shipment_and_assignment(
        db,
        org=auth.organization,
        driver=drv,
        actor_id=auth.user.id,
        shipment_id=payload.shipment_id,
        snap=payload.shipment_snapshot,
        is_test_call=payload.is_test_call,
    )
    wh = db.get(Warehouse, sh.warehouse_id) if sh else None
    lang = payload.language or dev.preferred_language or drv.preferred_language or "English"
    if lang not in SUPPORTED_LANGUAGES:
        lang = "English"

    settings = get_settings()
    call = VoiceCallSession(
        organization_id=auth.organization.id,
        shipment_id=sh.id if sh else f"test_{drv.id}",
        assignment_id=asg.id if asg else None,
        driver_id=drv.id,
        device_id=dev.id,
        shipment_tracking_id=sh.tracking_id if sh else "TEST-CALL",
        driver_name=drv.full_name,
        driver_mobile_masked=_mask_mobile(drv.mobile),
        vehicle_reg=veh_reg,
        pickup_city=sh.pickup_city if sh else "Chennai",
        pickup_warehouse=wh.name if wh else "Chennai Central Warehouse",
        delivery_city=sh.delivery_city if sh else "Coimbatore",
        language=lang,
        is_test_call=payload.is_test_call,
        status="CONNECTING",
        initiated_by_user_id=auth.user.id,
        initiated_at=now,
        expires_at=now + timedelta(seconds=settings.voice_call_ring_timeout_seconds),
    )
    db.add(call)
    db.flush()

    _record_call_event(
        db,
        call_id=call.id,
        organization_id=auth.organization.id,
        shipment_id=call.shipment_id,
        driver_id=drv.id,
        device_id=dev.id,
        assignment_id=call.assignment_id,
        event_type="call:initiate",
        payload={"language": lang, "is_test_call": payload.is_test_call},
    )
    _record_call_event(
        db,
        call_id=call.id,
        organization_id=auth.organization.id,
        shipment_id=call.shipment_id,
        driver_id=drv.id,
        device_id=dev.id,
        assignment_id=call.assignment_id,
        event_type="call:incoming",
        payload={"shipment_tracking_id": call.shipment_tracking_id},
    )
    write_audit(
        db,
        scope="COMPANY",
        organization_id=auth.organization.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="VOICE_CALL_INITIATED",
        entity_type="VOICE_CALL",
        entity_id=call.id,
        summary=f"Initiated {'test ' if payload.is_test_call else ''}Voice Connect call to {drv.full_name} for {call.shipment_tracking_id}",
    )
    db.commit()

    incoming_payload = {
        "type": "call:incoming",
        "call": {
            "call_id": call.id,
            "shipment_id": call.shipment_id,
            "shipment_tracking_id": call.shipment_tracking_id,
            "driver_id": call.driver_id,
            "driver_name": call.driver_name,
            "vehicle_reg": call.vehicle_reg,
            "pickup_city": call.pickup_city,
            "pickup_warehouse": call.pickup_warehouse,
            "delivery_city": call.delivery_city,
            "language": call.language,
            "is_test_call": call.is_test_call,
            "status": call.status,
            "expires_at": call.expires_at.isoformat(),
        },
    }

    delivered_ws = await hub.send_to_driver(dev.id, incoming_payload)

    push_results = []
    if not delivered_ws or active_push_subs:
        for sub in active_push_subs:
            res = send_web_push(
                endpoint=sub.endpoint,
                p256dh=sub.p256dh,
                auth=sub.auth,
                payload={
                    "title": "LogiCore — Incoming Verification Call",
                    "body": f"Shipment {call.shipment_tracking_id} ({call.pickup_city} -> {call.delivery_city}). Tap to answer.",
                    "call_id": call.id,
                    "driver_id": call.driver_id,
                    "url": f"/driver/connect/active?callId={call.id}",
                },
                ttl_seconds=settings.voice_call_ring_timeout_seconds,
            )
            sub.last_pushed_at = now
            if res.get("expired"):
                sub.active = False
            push_results.append(res)
        if push_results:
            db.commit()

    if not delivered_ws and not any(r.get("ok") for r in push_results):
        # Device disconnected right before send
        if not active_push_subs:
            call.status = "DISCONNECTED"
            call.ended_at = now
            call.failure_reason = "Driver socket disconnected before ringtone delivery"
            db.commit()

    serialized = _serialize_call(call, include_demo_code=True)
    await hub.broadcast_to_admins(
        auth.organization.id,
        {"type": "call:update", "call": serialized},
    )
    return {
        "call": serialized,
        "ws_delivered": delivered_ws,
        "push_attempted": len(push_results),
    }


@router.get("/api/voice-connect/calls/{call_id}")
def get_voice_call_status(
    call_id: str,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    call = db.get(VoiceCallSession, call_id)
    if not call or call.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Call not found")
    events = db.scalars(
        select(VoiceCallEvent)
        .where(VoiceCallEvent.call_id == call.id)
        .order_by(VoiceCallEvent.created_at.asc())
    ).all()
    return {
        "call": _serialize_call(call, include_demo_code=True),
        "events": [
            {
                "id": e.id,
                "event_type": e.event_type,
                "payload": e.payload_json,
                "created_at": e.created_at.isoformat(),
            }
            for e in events
        ],
    }


@router.post("/api/voice-connect/calls/{call_id}/cancel")
async def cancel_driver_call(
    call_id: str,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    call = db.get(VoiceCallSession, call_id)
    if not call or call.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Call not found")
    if call.status in {"VERIFIED", "DECLINED", "MISSED", "CANCELLED", "EXPIRED", "FAILED"}:
        return {"call": _serialize_call(call, include_demo_code=True)}

    now = _utcnow()
    call.status = "CANCELLED"
    call.ended_at = now
    call.failure_reason = f"Cancelled by {auth.user.full_name}"
    _DEMO_WAREHOUSE_CODES.pop(call.id, None)
    _record_call_event(
        db,
        call_id=call.id,
        organization_id=auth.organization.id,
        shipment_id=call.shipment_id,
        driver_id=call.driver_id,
        device_id=call.device_id,
        assignment_id=call.assignment_id,
        event_type="call:cancelled",
        payload={"by": auth.user.full_name},
    )
    db.commit()

    await hub.send_to_driver(
        call.device_id,
        {"type": "call:cancelled", "call_id": call.id, "reason": call.failure_reason},
    )
    serialized = _serialize_call(call, include_demo_code=True)
    await hub.broadcast_to_admins(auth.organization.id, {"type": "call:update", "call": serialized})
    return {"call": serialized}


@router.post("/api/voice-connect/calls/{call_id}/resend-code")
async def resend_pickup_code(
    call_id: str,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    call = db.get(VoiceCallSession, call_id)
    if not call or call.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Call not found")
    if call.status not in {"AWAITING_PICKUP_CODE", "VERIFYING", "ANSWERED", "AWAITING_DRIVER_RESPONSE"}:
        raise HTTPException(status_code=409, detail=f"Cannot issue code in call state {call.status}")

    now = _utcnow()
    settings = get_settings()
    last_sent = _as_utc(call.pickup_last_sent_at)
    if last_sent:
        elapsed = (now - last_sent).total_seconds()
        if elapsed < settings.otp_resend_cooldown_seconds:
            raise HTTPException(
                status_code=429,
                detail=f"Resend cooldown active ({int(settings.otp_resend_cooldown_seconds - elapsed)}s remaining)",
            )

    code = _issue_pickup_code_for_call(db, call, now)
    db.commit()

    serialized = _serialize_call(call, include_demo_code=True)
    await hub.broadcast_to_admins(auth.organization.id, {"type": "call:update", "call": serialized})
    await hub.send_to_driver(
        call.device_id,
        {
            "type": "verification:requested",
            "call_id": call.id,
            "status": call.status,
            "attempts_remaining": call.pickup_max_attempts,
            "expires_at": call.pickup_code_expires_at.isoformat() if call.pickup_code_expires_at else None,
        },
    )
    return {"call": serialized, "warehouse_demo_pickup_code": code}


@router.post("/api/voice-connect/reassign")
async def revoke_driver_on_reassignment(
    payload: ReassignRevokeRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    now = _utcnow()
    active_calls = db.scalars(
        select(VoiceCallSession).where(
            VoiceCallSession.organization_id == auth.organization.id,
            VoiceCallSession.driver_id == payload.previous_driver_id,
            VoiceCallSession.shipment_id == payload.shipment_id,
            VoiceCallSession.status.notin_(["VERIFIED", "DECLINED", "MISSED", "CANCELLED", "EXPIRED"]),
        )
    ).all()
    for c in active_calls:
        c.status = "CANCELLED"
        c.ended_at = now
        c.failure_reason = payload.reason
        _DEMO_WAREHOUSE_CODES.pop(c.id, None)

    assignments = db.scalars(
        select(DriverAssignment).where(
            DriverAssignment.organization_id == auth.organization.id,
            DriverAssignment.shipment_id == payload.shipment_id,
            DriverAssignment.driver_id == payload.previous_driver_id,
            DriverAssignment.status.in_(["PENDING_VERIFICATION", "ACTIVE", "PENDING_HANDOVER"]),
        )
    ).all()
    for asg in assignments:
        asg.status = "REVOKED"
        asg.ended_at = now
        asg.location_consent_granted = False

    devices = db.scalars(
        select(DriverDevice).where(
            DriverDevice.organization_id == auth.organization.id,
            DriverDevice.driver_id == payload.previous_driver_id,
            DriverDevice.status != "REVOKED",
        )
    ).all()
    for dev in devices:
        dev.status = "REVOKED"
        dev.disconnected_at = now
        await hub.disconnect_driver_device(dev.id, reason=payload.reason)

    db.commit()
    await hub.broadcast_to_admins(
        auth.organization.id,
        {
            "type": "driver:status",
            "driver_id": payload.previous_driver_id,
            "connection_status": "NOT_PAIRED",
        },
    )
    return {"ok": True, "revoked_driver_id": payload.previous_driver_id}


def _issue_pickup_code_for_call(db: Session, call: VoiceCallSession, now: datetime) -> str:
    settings = get_settings()
    code = generate_numeric_otp(6)
    call.pickup_code_hash = hash_secret_token(code)
    call.pickup_code_expires_at = now + timedelta(seconds=settings.otp_ttl_seconds)
    call.pickup_attempts = 0
    call.pickup_last_sent_at = now
    call.status = "AWAITING_PICKUP_CODE"

    if call.assignment_id:
        _invalidate_pending_challenges(db, call.assignment_id)
        chk = VerificationChallenge(
            organization_id=call.organization_id,
            shipment_id=call.shipment_id,
            assignment_id=call.assignment_id,
            driver_id=call.driver_id,
            channel="VOICE_CONNECT",
            language=call.language,
            otp_hash=call.pickup_code_hash,
            status="PENDING",
            max_attempts=settings.otp_max_attempts,
            last_sent_at=now,
            expires_at=call.pickup_code_expires_at,
        )
        db.add(chk)

    _DEMO_WAREHOUSE_CODES[call.id] = (code, call.pickup_code_expires_at)
    _record_call_event(
        db,
        call_id=call.id,
        organization_id=call.organization_id,
        shipment_id=call.shipment_id,
        driver_id=call.driver_id,
        device_id=call.device_id,
        assignment_id=call.assignment_id,
        event_type="verification:requested",
        payload={"expires_at": call.pickup_code_expires_at.isoformat()},
    )
    return code


# ---------------------------------------------------------------------------
# Driver Device Pairing, Capabilities, Call Handling, Keypad, OTP & GPS
# ---------------------------------------------------------------------------


@router.get("/api/voice-connect/connect/{token}")
def inspect_pairing_token(token: str, db: Session = Depends(get_db)):
    rec = db.scalar(
        select(DriverPairingToken).where(
            DriverPairingToken.token_hash == hash_secret_token(token.strip())
        )
    )
    if not rec:
        raise HTTPException(status_code=404, detail="Pairing link not found")
    if rec.status == "USED":
        raise HTTPException(status_code=410, detail="Pairing link already used")
    if rec.status == "REVOKED":
        raise HTTPException(status_code=410, detail="Pairing link was revoked")
    if _as_utc(rec.expires_at) <= _utcnow():
        rec.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=410, detail="Pairing link expired")

    drv = db.get(Driver, rec.driver_id)
    if not drv:
        raise HTTPException(status_code=404, detail="Driver unavailable")

    return {
        "pairing_id": rec.id,
        "driver_id": drv.id,
        "driver_name": drv.full_name,
        "masked_mobile": _mask_mobile(drv.mobile),
        "vehicle_reg": rec.vehicle_reg or "TN 01 AB 1234",
        "preferred_language": drv.preferred_language,
        "available_languages": list(SUPPORTED_LANGUAGES.keys()),
        "expires_at": rec.expires_at.isoformat(),
        "vapid_public_key": get_vapid_public_key(),
    }


def _consume_pairing_and_issue_device(
    db: Session,
    rec: DriverPairingToken,
    device_label: str,
    preferred_language: str | None,
) -> tuple[DriverDevice, Driver, str]:
    now = _utcnow()
    if rec.status != "PENDING":
        raise HTTPException(status_code=410, detail=f"Pairing token is {rec.status.lower()}")
    if _as_utc(rec.expires_at) <= now:
        rec.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=410, detail="Pairing token expired")

    drv = db.get(Driver, rec.driver_id)
    if not drv:
        raise HTTPException(status_code=404, detail="Driver unavailable")

    rec.status = "USED"
    rec.used_at = now

    # Revoke prior active devices for this driver so one active session owns the device slot
    old_devices = db.scalars(
        select(DriverDevice).where(
            DriverDevice.driver_id == drv.id,
            DriverDevice.status != "REVOKED",
        )
    ).all()
    for od in old_devices:
        od.status = "REVOKED"
        od.disconnected_at = now

    raw_session_token = generate_opaque_token(32)
    lang = (
        preferred_language
        if preferred_language and preferred_language in SUPPORTED_LANGUAGES
        else drv.preferred_language
    )
    drv.preferred_language = lang
    settings = get_settings()
    dev = DriverDevice(
        organization_id=rec.organization_id,
        driver_id=drv.id,
        session_token_hash=hash_secret_token(raw_session_token),
        device_label=device_label[:160],
        preferred_language=lang,
        status="CONNECTED",
        last_heartbeat_at=now,
        connected_at=now,
        session_expires_at=now + timedelta(seconds=settings.device_session_ttl_seconds),
    )
    db.add(dev)
    db.flush()

    _record_call_event(
        db,
        organization_id=rec.organization_id,
        driver_id=drv.id,
        device_id=dev.id,
        event_type="driver:pair",
        payload={"device_label": dev.device_label, "language": lang},
    )
    db.commit()
    return dev, drv, raw_session_token


@router.post("/api/voice-connect/connect/{token}/pair")
async def complete_pairing_by_token(
    token: str,
    payload: CompletePairingRequest,
    db: Session = Depends(get_db),
):
    rec = db.scalar(
        select(DriverPairingToken).where(
            DriverPairingToken.token_hash == hash_secret_token(token.strip())
        )
    )
    if not rec:
        raise HTTPException(status_code=404, detail="Invalid pairing token")
    dev, drv, raw_session_token = _consume_pairing_and_issue_device(
        db, rec, payload.device_label, payload.preferred_language
    )
    await hub.broadcast_to_admins(
        dev.organization_id,
        {
            "type": "driver:status",
            "driver_id": drv.id,
            "device_id": dev.id,
            "connection_status": "CONNECTED",
            "device_label": dev.device_label,
        },
    )
    return {
        "device_id": dev.id,
        "device_session_token": raw_session_token,
        "driver_id": drv.id,
        "driver_name": drv.full_name,
        "masked_mobile": _mask_mobile(drv.mobile),
        "vehicle_reg": rec.vehicle_reg or "TN 01 AB 1234",
        "preferred_language": dev.preferred_language,
        "session_expires_at": dev.session_expires_at.isoformat(),
        "vapid_public_key": get_vapid_public_key(),
    }


@router.post("/api/voice-connect/connect/pair-by-code")
async def complete_pairing_by_short_code(
    payload: PairByCodeRequest,
    db: Session = Depends(get_db),
):
    code_hash = hash_secret_token(payload.pairing_code.strip())
    rec = db.scalar(
        select(DriverPairingToken)
        .where(
            DriverPairingToken.short_code_hash == code_hash,
            DriverPairingToken.status == "PENDING",
        )
        .order_by(DriverPairingToken.created_at.desc())
    )
    if not rec:
        raise HTTPException(status_code=404, detail="Invalid or expired pairing code")
    dev, drv, raw_session_token = _consume_pairing_and_issue_device(
        db, rec, payload.device_label, payload.preferred_language
    )
    await hub.broadcast_to_admins(
        dev.organization_id,
        {
            "type": "driver:status",
            "driver_id": drv.id,
            "device_id": dev.id,
            "connection_status": "CONNECTED",
            "device_label": dev.device_label,
        },
    )
    return {
        "device_id": dev.id,
        "device_session_token": raw_session_token,
        "driver_id": drv.id,
        "driver_name": drv.full_name,
        "masked_mobile": _mask_mobile(drv.mobile),
        "vehicle_reg": rec.vehicle_reg or "TN 01 AB 1234",
        "preferred_language": dev.preferred_language,
        "session_expires_at": dev.session_expires_at.isoformat(),
        "vapid_public_key": get_vapid_public_key(),
    }


@router.get("/api/voice-connect/device/state")
def get_driver_device_state(
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    drv = db.get(Driver, dev.driver_id)
    dev.last_heartbeat_at = _utcnow()
    dev.status = "CONNECTED"

    active_call = db.scalar(
        select(VoiceCallSession)
        .where(
            VoiceCallSession.device_id == dev.id,
            VoiceCallSession.status.notin_(["DECLINED", "MISSED", "CANCELLED", "EXPIRED", "FAILED"]),
        )
        .order_by(VoiceCallSession.initiated_at.desc())
    )
    active_asg = db.scalar(
        select(DriverAssignment)
        .where(
            DriverAssignment.driver_id == dev.driver_id,
            DriverAssignment.status.in_(["PENDING_VERIFICATION", "ACTIVE"]),
        )
        .order_by(DriverAssignment.assigned_at.desc())
    )
    db.commit()

    return {
        "device_id": dev.id,
        "driver_id": dev.driver_id,
        "driver_name": drv.full_name if drv else "Driver",
        "masked_mobile": _mask_mobile(drv.mobile if drv else None),
        "preferred_language": dev.preferred_language,
        "sound_enabled": dev.sound_enabled,
        "notifications_enabled": dev.notifications_enabled,
        "gps_permission": dev.gps_permission,
        "vapid_public_key": get_vapid_public_key(),
        "active_call": _serialize_call(active_call, include_demo_code=False) if active_call else None,
        "active_tracking_token": active_asg.tracking_token if active_asg and active_asg.pickup_confirmed else None,
    }


@router.post("/api/voice-connect/device/capabilities")
async def update_device_capabilities(
    payload: DeviceCapabilitiesRequest,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    now = _utcnow()
    if payload.device_label is not None:
        dev.device_label = payload.device_label[:160]
    if payload.preferred_language is not None and payload.preferred_language in SUPPORTED_LANGUAGES:
        dev.preferred_language = payload.preferred_language
        drv = db.get(Driver, dev.driver_id)
        if drv:
            drv.preferred_language = payload.preferred_language
    if payload.sound_enabled is not None:
        dev.sound_enabled = payload.sound_enabled
    if payload.notifications_enabled is not None:
        dev.notifications_enabled = payload.notifications_enabled
    if payload.gps_permission is not None:
        dev.gps_permission = payload.gps_permission[:24]
    if payload.speech_voices_count is not None:
        dev.speech_voices_count = max(0, payload.speech_voices_count)
    if payload.available_languages is not None:
        dev.available_languages_json = payload.available_languages[:16]
    dev.last_heartbeat_at = now
    dev.status = "CONNECTED"
    db.commit()

    await hub.broadcast_to_admins(
        dev.organization_id,
        {
            "type": "driver:capabilities",
            "driver_id": dev.driver_id,
            "device_id": dev.id,
            "connection_status": _compute_device_connection_state(dev, hub.has_driver_socket(dev.id)),
            "sound_enabled": dev.sound_enabled,
            "notifications_enabled": dev.notifications_enabled,
            "gps_permission": dev.gps_permission,
            "speech_voices_count": dev.speech_voices_count,
            "preferred_language": dev.preferred_language,
        },
    )
    return {"ok": True, "preferred_language": dev.preferred_language}


@router.post("/api/voice-connect/device/push-subscribe")
def subscribe_driver_push(
    payload: PushSubscribeRequest,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(PushSubscriptionRecord).where(PushSubscriptionRecord.endpoint == payload.endpoint)
    )
    if existing:
        existing.driver_id = dev.driver_id
        existing.device_id = dev.id
        existing.p256dh = payload.p256dh
        existing.auth = payload.auth
        existing.user_agent = payload.user_agent
        existing.active = True
    else:
        db.add(
            PushSubscriptionRecord(
                organization_id=dev.organization_id,
                driver_id=dev.driver_id,
                device_id=dev.id,
                endpoint=payload.endpoint,
                p256dh=payload.p256dh,
                auth=payload.auth,
                user_agent=payload.user_agent,
                active=True,
            )
        )
    dev.notifications_enabled = True
    db.commit()
    return {"subscribed": True}


@router.delete("/api/voice-connect/device/push-subscribe")
def unsubscribe_driver_push(
    payload: PushUnsubscribeRequest,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(PushSubscriptionRecord).where(
            PushSubscriptionRecord.endpoint == payload.endpoint,
            PushSubscriptionRecord.device_id == dev.id,
        )
    )
    if existing:
        db.delete(existing)
    dev.notifications_enabled = False
    db.commit()
    return {"unsubscribed": True}


def _get_device_call(db: Session, dev: DriverDevice, call_id: str) -> VoiceCallSession:
    call = db.get(VoiceCallSession, call_id)
    if not call or call.device_id != dev.id or call.driver_id != dev.driver_id:
        raise HTTPException(status_code=404, detail="Call session not found for this device")
    return call


@router.post("/api/voice-connect/device/calls/{call_id}/ringing")
async def mark_call_ringing(
    call_id: str,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    call = _get_device_call(db, dev, call_id)
    if call.status in {"INITIALISING", "CONNECTING"}:
        call.status = "RINGING"
        call.ringing_at = _utcnow()
        _record_call_event(
            db,
            call_id=call.id,
            organization_id=call.organization_id,
            shipment_id=call.shipment_id,
            driver_id=call.driver_id,
            device_id=dev.id,
            assignment_id=call.assignment_id,
            event_type="call:ringing",
        )
        db.commit()
        await hub.broadcast_to_admins(
            call.organization_id,
            {"type": "call:update", "call": _serialize_call(call, include_demo_code=True)},
        )
    return {"call": _serialize_call(call, include_demo_code=False)}


@router.post("/api/voice-connect/device/calls/{call_id}/answer")
async def answer_driver_call(
    call_id: str,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    call = _get_device_call(db, dev, call_id)
    if call.status in {"DECLINED", "MISSED", "CANCELLED", "EXPIRED", "FAILED"}:
        raise HTTPException(status_code=410, detail=f"Call is already {call.status.lower()}")
    now = _utcnow()
    if _as_utc(call.expires_at) <= now and call.status in {"INITIALISING", "CONNECTING", "RINGING"}:
        call.status = "EXPIRED"
        call.ended_at = now
        db.commit()
        raise HTTPException(status_code=410, detail="Incoming call expired")

    if call.status in {"INITIALISING", "CONNECTING", "RINGING", "ANSWERED"}:
        call.status = "AWAITING_DRIVER_RESPONSE"
        call.answered_at = call.answered_at or now
        _record_call_event(
            db,
            call_id=call.id,
            organization_id=call.organization_id,
            shipment_id=call.shipment_id,
            driver_id=call.driver_id,
            device_id=dev.id,
            assignment_id=call.assignment_id,
            event_type="call:answered",
        )
        db.commit()
        await hub.broadcast_to_admins(
            call.organization_id,
            {"type": "call:update", "call": _serialize_call(call, include_demo_code=True)},
        )
    return {"call": _serialize_call(call, include_demo_code=False)}


@router.post("/api/voice-connect/device/calls/{call_id}/decline")
async def decline_driver_call(
    call_id: str,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    call = _get_device_call(db, dev, call_id)
    if call.status in {"VERIFIED", "CANCELLED", "MISSED", "EXPIRED"}:
        return {"call": _serialize_call(call, include_demo_code=False)}
    now = _utcnow()
    call.status = "DECLINED"
    call.ended_at = now
    _DEMO_WAREHOUSE_CODES.pop(call.id, None)
    if call.assignment_id:
        asg = db.get(DriverAssignment, call.assignment_id)
        if asg:
            asg.driver_response = "DECLINED"
    _record_call_event(
        db,
        call_id=call.id,
        organization_id=call.organization_id,
        shipment_id=call.shipment_id,
        driver_id=call.driver_id,
        device_id=dev.id,
        assignment_id=call.assignment_id,
        event_type="call:declined",
    )
    db.commit()
    await hub.broadcast_to_admins(
        call.organization_id,
        {"type": "call:update", "call": _serialize_call(call, include_demo_code=True)},
    )
    return {"call": _serialize_call(call, include_demo_code=False)}


@router.post("/api/voice-connect/device/calls/{call_id}/keypad")
async def process_device_keypad(
    call_id: str,
    payload: KeypadPressRequest,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    call = _get_device_call(db, dev, call_id)
    if call.status in {"DECLINED", "MISSED", "CANCELLED", "EXPIRED", "FAILED"}:
        raise HTTPException(status_code=410, detail=f"Call is {call.status.lower()}")

    digit = payload.digit.strip()
    now = _utcnow()
    action = "KEY_PRESSED"

    if digit == "1":
        if call.assignment_id:
            asg = db.get(DriverAssignment, call.assignment_id)
            if asg:
                if asg.status in {"REVOKED", "REPLACED"}:
                    raise HTTPException(status_code=410, detail="Assignment revoked")
                asg.driver_response = "ACCEPTED"
        _record_call_event(
            db,
            call_id=call.id,
            organization_id=call.organization_id,
            shipment_id=call.shipment_id,
            driver_id=call.driver_id,
            device_id=dev.id,
            assignment_id=call.assignment_id,
            event_type="assignment:accepted",
        )
        if call.is_test_call:
            call.status = "VERIFIED"
            call.pickup_verified_at = now
            call.ended_at = now
            action = "TEST_CALL_ACCEPTED"
        else:
            _issue_pickup_code_for_call(db, call, now)
            action = "ASSIGNMENT_ACCEPTED_AWAITING_CODE"

    elif digit == "2":
        call.status = "DECLINED"
        call.ended_at = now
        _DEMO_WAREHOUSE_CODES.pop(call.id, None)
        if call.assignment_id:
            asg = db.get(DriverAssignment, call.assignment_id)
            if asg:
                asg.driver_response = "DECLINED"
        _record_call_event(
            db,
            call_id=call.id,
            organization_id=call.organization_id,
            shipment_id=call.shipment_id,
            driver_id=call.driver_id,
            device_id=dev.id,
            assignment_id=call.assignment_id,
            event_type="assignment:rejected",
        )
        action = "ASSIGNMENT_REJECTED"

    elif digit == "3":
        action = "REPEAT_INSTRUCTIONS"

    elif digit == "4":
        langs = list(SUPPORTED_LANGUAGES.keys())
        if payload.language and payload.language in SUPPORTED_LANGUAGES:
            nxt = payload.language
        else:
            curr = call.language if call.language in langs else "English"
            nxt = langs[(langs.index(curr) + 1) % len(langs)]
        call.language = nxt
        dev.preferred_language = nxt
        drv = db.get(Driver, dev.driver_id)
        if drv:
            drv.preferred_language = nxt
        action = "LANGUAGE_CHANGED"

    elif digit == "5":
        _record_call_event(
            db,
            call_id=call.id,
            organization_id=call.organization_id,
            shipment_id=call.shipment_id,
            driver_id=call.driver_id,
            device_id=dev.id,
            assignment_id=call.assignment_id,
            event_type="call:assistance",
            payload={"driver_name": call.driver_name},
        )
        action = "ASSISTANCE_REQUESTED"

    db.commit()
    await hub.broadcast_to_admins(
        call.organization_id,
        {
            "type": "call:update",
            "action": action,
            "digit": digit,
            "call": _serialize_call(call, include_demo_code=True),
        },
    )
    return {
        "action": action,
        "language": call.language,
        "call": _serialize_call(call, include_demo_code=False),
    }


@router.post("/api/voice-connect/device/calls/{call_id}/verify-code")
async def verify_device_pickup_code(
    call_id: str,
    payload: VerifyPickupCodeRequest,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    call = _get_device_call(db, dev, call_id)
    if call.status not in {"AWAITING_PICKUP_CODE", "VERIFYING"}:
        raise HTTPException(status_code=409, detail=f"Pickup code cannot be verified in state {call.status}")
    if not call.pickup_code_hash or not call.pickup_code_expires_at:
        raise HTTPException(status_code=400, detail="No active pickup code generated; press 1 first")

    if call.assignment_id:
        asg = db.get(DriverAssignment, call.assignment_id)
        if asg and asg.status in {"REVOKED", "REPLACED"}:
            raise HTTPException(status_code=410, detail="Assignment has been revoked or replaced")

    now = _utcnow()
    _record_call_event(
        db,
        call_id=call.id,
        organization_id=call.organization_id,
        shipment_id=call.shipment_id,
        driver_id=call.driver_id,
        device_id=dev.id,
        assignment_id=call.assignment_id,
        event_type="verification:submitted",
    )

    exp = _as_utc(call.pickup_code_expires_at)
    if exp and exp <= now:
        call.status = "EXPIRED"
        call.ended_at = now
        call.failure_reason = "Pickup code expired (5-minute window exceeded)"
        _DEMO_WAREHOUSE_CODES.pop(call.id, None)
        _record_call_event(
            db,
            call_id=call.id,
            organization_id=call.organization_id,
            shipment_id=call.shipment_id,
            driver_id=call.driver_id,
            device_id=dev.id,
            assignment_id=call.assignment_id,
            event_type="verification:expired",
        )
        db.commit()
        await hub.broadcast_to_admins(
            call.organization_id,
            {"type": "call:update", "call": _serialize_call(call, include_demo_code=True)},
        )
        raise HTTPException(status_code=410, detail="Pickup code expired. Ask dispatch to resend code.")

    if call.pickup_attempts >= call.pickup_max_attempts:
        call.status = "FAILED"
        call.ended_at = now
        call.failure_reason = "Maximum verification attempts reached"
        db.commit()
        raise HTTPException(status_code=429, detail="Maximum verification attempts reached")

    call.pickup_attempts += 1
    submitted_hash = hash_secret_token(payload.code.strip())
    if not hmac.compare_digest(submitted_hash, call.pickup_code_hash):
        remaining = max(0, call.pickup_max_attempts - call.pickup_attempts)
        if remaining == 0:
            call.status = "FAILED"
            call.ended_at = now
            call.failure_reason = "Maximum pickup code attempts exceeded"
            sh = db.get(Shipment, call.shipment_id)
            if sh:
                sh.status = "VERIFICATION_FAILED"
        _record_call_event(
            db,
            call_id=call.id,
            organization_id=call.organization_id,
            shipment_id=call.shipment_id,
            driver_id=call.driver_id,
            device_id=dev.id,
            assignment_id=call.assignment_id,
            event_type="verification:failed",
            payload={"attempts_remaining": remaining},
        )
        db.commit()
        await hub.broadcast_to_admins(
            call.organization_id,
            {"type": "call:update", "call": _serialize_call(call, include_demo_code=True)},
        )
        raise HTTPException(
            status_code=400,
            detail=f"Incorrect pickup code ({remaining} attempt{'s' if remaining != 1 else ''} remaining)",
        )

    # Success — single-use invalidation; do NOT mark pickup_confirmed yet!
    call.status = "VERIFIED"
    call.pickup_verified_at = now
    call.pickup_code_hash = None
    _DEMO_WAREHOUSE_CODES.pop(call.id, None)

    if call.assignment_id:
        asg = db.get(DriverAssignment, call.assignment_id)
        if asg:
            asg.driver_response = "ACCEPTED"
            asg.channel_verified = True
        chk = db.scalar(
            select(VerificationChallenge)
            .where(
                VerificationChallenge.assignment_id == call.assignment_id,
                VerificationChallenge.status == "PENDING",
            )
            .order_by(VerificationChallenge.last_sent_at.desc())
        )
        if chk:
            chk.status = "VERIFIED"
            chk.verified_at = now
            chk.verified_method = "VOICE_CONNECT"

    _record_call_event(
        db,
        call_id=call.id,
        organization_id=call.organization_id,
        shipment_id=call.shipment_id,
        driver_id=call.driver_id,
        device_id=dev.id,
        assignment_id=call.assignment_id,
        event_type="verification:success",
        payload={"verified_at": now.isoformat()},
    )
    db.commit()
    await hub.broadcast_to_admins(
        call.organization_id,
        {"type": "call:update", "call": _serialize_call(call, include_demo_code=True)},
    )
    return {
        "verified": True,
        "pickup_confirmed": False,
        "call": _serialize_call(call, include_demo_code=False),
    }


@router.post("/api/voice-connect/device/calls/{call_id}/confirm-pickup")
async def confirm_device_pickup(
    call_id: str,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    call = _get_device_call(db, dev, call_id)
    if call.status != "VERIFIED":
        raise HTTPException(status_code=403, detail="Pickup code verification required first")

    now = _utcnow()
    call.pickup_confirmed = True
    call.ended_at = call.ended_at or now
    tracking_token = None

    if call.assignment_id:
        asg = db.get(DriverAssignment, call.assignment_id)
        sh = db.get(Shipment, call.shipment_id)
        drv = db.get(Driver, call.driver_id)
        if asg and asg.status in {"REVOKED", "REPLACED"}:
            raise HTTPException(status_code=410, detail="Assignment was revoked")
        if asg and sh and drv:
            asg.pickup_confirmed = True
            _activate_handover_if_applicable(db, sh, asg, drv)
            sh.status = "PICKUP_CONFIRMED"
            tracking_token = asg.tracking_token
            db.add(
                ShipmentEvent(
                    organization_id=sh.organization_id,
                    shipment_id=sh.id,
                    event_type="PICKUP_CONFIRMED",
                    title="Pickup Confirmed (Voice Connect)",
                    description=f"Driver {drv.full_name} verified 6-digit pickup code and confirmed consignment pickup.",
                    actor=drv.full_name,
                )
            )

    db.commit()
    await hub.broadcast_to_admins(
        call.organization_id,
        {
            "type": "call:update",
            "pickup_confirmed": True,
            "tracking_token": tracking_token,
            "call": _serialize_call(call, include_demo_code=True),
        },
    )
    return {
        "pickup_confirmed": True,
        "tracking_token": tracking_token,
        "call": _serialize_call(call, include_demo_code=False),
    }


@router.post("/api/voice-connect/device/calls/{call_id}/end")
async def end_device_call(
    call_id: str,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    call = _get_device_call(db, dev, call_id)
    now = _utcnow()
    if call.status in {"ANSWERED", "AWAITING_DRIVER_RESPONSE", "AWAITING_PICKUP_CODE", "VERIFYING"}:
        call.status = "DISCONNECTED"
    call.ended_at = call.ended_at or now
    _record_call_event(
        db,
        call_id=call.id,
        organization_id=call.organization_id,
        shipment_id=call.shipment_id,
        driver_id=call.driver_id,
        device_id=dev.id,
        assignment_id=call.assignment_id,
        event_type="call:ended",
    )
    db.commit()
    await hub.broadcast_to_admins(
        call.organization_id,
        {"type": "call:update", "call": _serialize_call(call, include_demo_code=True)},
    )
    return {"call": _serialize_call(call, include_demo_code=False)}


@router.post("/api/voice-connect/device/gps/consent")
async def record_device_gps_consent(
    action: str = Query(...),
    reason: str | None = Query(default=None),
    tracking_token: str | None = Query(default=None),
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    act = action.upper()
    if act not in {"GRANTED", "DENIED", "WITHDRAWN"}:
        raise HTTPException(status_code=400, detail="Invalid consent action")
    dev.gps_permission = act
    asg = (
        db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == tracking_token))
        if tracking_token
        else db.scalar(
            select(DriverAssignment)
            .where(DriverAssignment.driver_id == dev.driver_id, DriverAssignment.status == "ACTIVE")
            .order_by(DriverAssignment.assigned_at.desc())
        )
    )
    sh = db.get(Shipment, asg.shipment_id) if asg else None
    if asg:
        asg.location_consent_granted = act == "GRANTED"
        if act in {"DENIED", "WITHDRAWN"} and sh:
            sh.tracking_health = "TRACKING_UNAVAILABLE"
        db.add(
            ConsentEvent(
                organization_id=asg.organization_id,
                assignment_id=asg.id,
                driver_id=dev.driver_id,
                action=act,
                source="BROWSER_GEOLOCATION",
                reason=reason,
            )
        )
    if act in {"DENIED", "WITHDRAWN"}:
        _LIVE_DEVICE_GPS.pop(dev.driver_id, None)
    _record_call_event(
        db,
        organization_id=dev.organization_id,
        shipment_id=asg.shipment_id if asg else None,
        driver_id=dev.driver_id,
        device_id=dev.id,
        assignment_id=asg.id if asg else None,
        event_type="tracking:consent" if act == "GRANTED" else "tracking:stopped",
        payload={"action": act, "reason": reason},
    )
    db.commit()
    await hub.broadcast_to_admins(
        dev.organization_id,
        {
            "type": "tracking:consent",
            "driver_id": dev.driver_id,
            "shipment_id": asg.shipment_id if asg else None,
            "action": act,
        },
    )
    return {"ok": True, "gps_permission": dev.gps_permission}


@router.post("/api/voice-connect/device/gps")
async def push_device_gps(
    payload: DeviceGpsRequest,
    dev: DriverDevice = Depends(_require_driver_device),
    db: Session = Depends(get_db),
):
    asg = (
        db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == payload.tracking_token))
        if payload.tracking_token
        else db.scalar(
            select(DriverAssignment)
            .where(
                DriverAssignment.driver_id == dev.driver_id,
                DriverAssignment.status.in_(["ACTIVE", "PENDING_VERIFICATION", "PENDING_HANDOVER"]),
            )
            .order_by(DriverAssignment.assigned_at.desc())
        )
    )
    if asg and asg.driver_id != dev.driver_id:
        raise HTTPException(status_code=403, detail="Tracking token does not belong to this driver")
    if asg and asg.status in {"REVOKED", "REPLACED", "COMPLETED"}:
        raise HTTPException(status_code=403, detail=f"Assignment is {asg.status.lower()}")

    # Require explicit device consent via tracking_consent or granted status
    if asg is None and dev.gps_permission != "GRANTED":
        raise HTTPException(status_code=403, detail="Driver location consent not granted")

    now_iso = _utcnow().isoformat()
    sh = db.get(Shipment, asg.shipment_id) if asg else None

    if asg:
        if not asg.location_consent_granted:
            asg.location_consent_granted = True
            db.flush()

        res = ingest_gps_observation(
            PushGpsRequest(
                token=asg.tracking_token,
                lat=payload.lat,
                lng=payload.lng,
                accuracy_meters=payload.accuracy_meters,
                speed_kmh=payload.speed_kmh,
                heading_deg=payload.heading_deg,
                source="BROWSER_GEOLOCATION",
                event_timestamp=payload.event_timestamp,
            ),
            db,
        )
        if not res.get("accepted"):
            return res
    else:
        res = {"accepted": True, "route_progress": sh.route_progress if sh else None, "tracking_health": "HEALTHY"}

    _LIVE_DEVICE_GPS[dev.driver_id] = {
        "lat": payload.lat,
        "lng": payload.lng,
        "accuracy_meters": payload.accuracy_meters,
        "speed_kmh": payload.speed_kmh,
        "shipment_id": asg.shipment_id if asg else None,
        "shipment_tracking_id": sh.tracking_id if sh else None,
        "updated_at": now_iso,
    }
    _record_call_event(
        db,
        organization_id=dev.organization_id,
        shipment_id=asg.shipment_id if asg else None,
        driver_id=dev.driver_id,
        device_id=dev.id,
        assignment_id=asg.id if asg else None,
        event_type="tracking:location",
        payload={
            "lat": payload.lat,
            "lng": payload.lng,
            "accuracy_meters": payload.accuracy_meters,
            "speed_kmh": payload.speed_kmh,
            "route_progress": res.get("route_progress"),
        },
    )
    db.commit()
    await hub.broadcast_to_admins(
        dev.organization_id,
        {
            "type": "tracking:location",
            "driver_id": dev.driver_id,
            "shipment_id": asg.shipment_id if asg else None,
            "shipment_tracking_id": sh.tracking_id if sh else None,
            "lat": payload.lat,
            "lng": payload.lng,
            "accuracy_meters": payload.accuracy_meters,
            "speed_kmh": payload.speed_kmh,
            "route_progress": res.get("route_progress"),
            "tracking_health": res.get("tracking_health"),
            "timestamp": now_iso,
        },
    )
    return res


# ---------------------------------------------------------------------------
# Authenticated Real-Time WebSockets (Driver Device + Admin Control)
# ---------------------------------------------------------------------------


@router.websocket("/ws/voice-connect/driver")
async def ws_driver_device(websocket: WebSocket, token: str = Query(...)):
    with SessionLocal() as db:
        dev = db.scalar(
            select(DriverDevice).where(DriverDevice.session_token_hash == hash_secret_token(token.strip()))
        )
        if not dev or dev.status == "REVOKED":
            await websocket.close(code=4003, reason="Invalid or revoked driver session")
            return
        exp = _as_utc(dev.session_expires_at)
        if exp and exp <= _utcnow():
            await websocket.close(code=4003, reason="Expired driver session")
            return
        device_id = dev.id
        org_id = dev.organization_id
        driver_id = dev.driver_id
        dev.status = "CONNECTED"
        dev.last_heartbeat_at = _utcnow()
        _record_call_event(
            db,
            organization_id=org_id,
            driver_id=driver_id,
            device_id=device_id,
            event_type="driver:connected",
        )
        active_call = db.scalar(
            select(VoiceCallSession)
            .where(
                VoiceCallSession.device_id == device_id,
                VoiceCallSession.status.in_(["INITIALISING", "CONNECTING", "RINGING", "AWAITING_DRIVER_RESPONSE", "AWAITING_PICKUP_CODE", "VERIFIED"]),
            )
            .order_by(VoiceCallSession.initiated_at.desc())
        )
        serialized_call = _serialize_call(active_call, include_demo_code=False) if active_call else None
        db.commit()

    await websocket.accept()
    await hub.register_driver(device_id, org_id, driver_id, websocket)
    await hub.broadcast_to_admins(
        org_id,
        {
            "type": "driver:status",
            "driver_id": driver_id,
            "device_id": device_id,
            "connection_status": "CONNECTED",
            "ws_connected": True,
        },
    )
    await websocket.send_json(
        {
            "type": "driver:connected",
            "device_id": device_id,
            "driver_id": driver_id,
            "active_call": serialized_call,
        }
    )

    try:
        while True:
            msg = await websocket.receive_json()
            msg_type = msg.get("type")
            if msg_type == "driver:heartbeat":
                with SessionLocal() as db:
                    dev = db.get(DriverDevice, device_id)
                    if not dev or dev.status == "REVOKED":
                        await websocket.close(code=4003, reason="Revoked")
                        return
                    dev.last_heartbeat_at = _utcnow()
                    dev.status = "CONNECTED"
                    db.commit()
                await websocket.send_json(
                    {"type": "driver:heartbeat:ack", "ts": _utcnow().isoformat()}
                )
    except WebSocketDisconnect:
        await hub.unregister_driver(device_id, websocket)
        with SessionLocal() as db:
            dev = db.get(DriverDevice, device_id)
            if dev and dev.status != "REVOKED":
                dev.status = "RECONNECTING"
                db.commit()
        await hub.broadcast_to_admins(
            org_id,
            {
                "type": "driver:status",
                "driver_id": driver_id,
                "device_id": device_id,
                "connection_status": "RECONNECTING",
                "ws_connected": False,
            },
        )


@router.websocket("/ws/voice-connect/admin")
async def ws_admin_voice(websocket: WebSocket, token: str = Query(...)):
    from backend.app.models import Membership, UserSession
    from backend.app.security import decode_access_jwt

    org_id: str | None = None
    try:
        claims = decode_access_jwt(token.strip())
        with SessionLocal() as db:
            sess = db.scalar(
                select(UserSession).where(
                    UserSession.id == claims.get("sid"),
                    UserSession.token_jti == claims.get("jti"),
                    UserSession.revoked_at.is_(None),
                )
            )
            if not sess or _as_utc(sess.expires_at) <= _utcnow():
                await websocket.close(code=4001, reason="Invalid session")
                return
            org_id = claims.get("org") or sess.active_org_id
            mem = db.scalar(
                select(Membership).where(
                    Membership.user_id == sess.user_id,
                    Membership.organization_id == org_id,
                    Membership.status == "ACTIVE",
                )
            )
            if not mem or mem.role not in {
                "ORG_OWNER",
                "COMPANY_ADMIN",
                "OPERATIONS_MANAGER",
                "WAREHOUSE_MANAGER",
                "DISPATCHER",
                "AUDITOR",
            }:
                await websocket.close(code=4003, reason="Forbidden")
                return
    except Exception:
        await websocket.close(code=4001, reason="Unauthorized")
        return

    await websocket.accept()
    await hub.register_admin(org_id, websocket)
    await websocket.send_json({"type": "admin:connected", "organization_id": org_id})
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await hub.unregister_admin(org_id, websocket)
