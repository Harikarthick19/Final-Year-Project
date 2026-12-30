from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database import get_db
from backend.app.models import (
    DevEmail,
    Driver,
    DriverAssignment,
    ExceptionApproval,
    ProviderCallbackLog,
    Shipment,
    ShipmentEvent,
    Vehicle,
    VerificationChallenge,
    Warehouse,
)
from backend.app.rbac import AuthContext, require_company_roles, write_audit
from backend.app.security import (
    generate_numeric_otp,
    generate_opaque_token,
    hash_secret_token,
    verify_webhook_signature,
)


router = APIRouter(prefix="/api", tags=["Accessible Driver Verification"])

SUPPORTED_LANGUAGES = {
    "English": {"reviewed": True, "greeting": "Hello. Confirm assignment"},
    "Tamil": {"reviewed": True, "greeting": "வணக்கம். சரக்கு ஒதுக்கீட்டை உறுதிப்படுத்தவும்"},
    "Hindi": {"reviewed": True, "greeting": "नमस्ते। असाइनमेंट की पुष्टि करें"},
    "Telugu": {"reviewed": False, "greeting": "నమస్కారం. అసైన్‌మెంట్‌ను నిర్ధారించండి"},
    "Malayalam": {"reviewed": False, "greeting": "നമസ്കാരം. അസൈൻമെന്റ് സ്ഥിരീകരിക്കുക"},
    "Kannada": {"reviewed": False, "greeting": "ನಮಸ್ಕಾರ. ನಿಯೋಜನೆಯನ್ನು ದೃಢೀಕರಿಸಿ"},
}


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _invalidate_pending_challenges(db: Session, assignment_id: str) -> None:
    pending = db.scalars(
        select(VerificationChallenge).where(
            VerificationChallenge.assignment_id == assignment_id,
            VerificationChallenge.status == "PENDING",
        )
    ).all()
    for c in pending:
        c.status = "SUPERSEDED"


def _activate_handover_if_applicable(db: Session, sh: Shipment, asg: DriverAssignment, driver: Driver) -> None:
    if asg.replaces_assignment_id:
        old_asg = db.get(DriverAssignment, asg.replaces_assignment_id)
        if old_asg:
            old_asg.status = "REPLACED"
            old_asg.ended_at = datetime.now(timezone.utc)
            old_asg.location_consent_granted = False
            old_drv = db.get(Driver, old_asg.driver_id)
            if old_drv and old_drv.id != driver.id:
                old_drv.availability = "AVAILABLE"
                old_drv.current_shipment_id = None
    asg.status = "ACTIVE"
    asg.activated_at = datetime.now(timezone.utc)
    sh.assigned_driver_id = driver.id
    sh.active_assignment_id = asg.id
    driver.availability = "ON_DUTY"
    driver.verification_status = "VERIFIED"
    driver.current_shipment_id = sh.id


class IssueChallengeRequest(BaseModel):
    assignment_id: str
    channel: str = "SMS_WEB"  # SMS_WEB | VOICE_DTMF | SMS_ONLY | WHATSAPP | WAREHOUSE_QR
    language: str = "English"


class DriverRespondRequest(BaseModel):
    response: str  # ACCEPT | DECLINE
    language: str | None = None


class DriverVerifyOtpRequest(BaseModel):
    code: str = Field(min_length=4, max_length=8)


class ConfirmPickupRequest(BaseModel):
    consignment_ok: bool = True
    vehicle_ok: bool = True


class DtmfEventRequest(BaseModel):
    digit: str
    feature_phone_code: str | None = None


class InboundSmsWhatsAppRequest(BaseModel):
    assignment_id: str
    channel: str  # SMS_ONLY | WHATSAPP
    action: str  # ACCEPT | DECLINE | HELP
    code: str | None = None


class QrVerifyRequest(BaseModel):
    qr_token: str
    short_code: str | None = None
    channel_code: str | None = None
    supervised_staff_verified: bool = False


class RequestExceptionRequest(BaseModel):
    assignment_id: str
    reason: str = Field(min_length=4, max_length=255)
    driver_acknowledgement: str = Field(min_length=2, max_length=255)
    offline_captured: bool = False


class DecideExceptionRequest(BaseModel):
    decision: str  # APPROVED | REJECTED
    notes: str = ""


@router.get("/driver/{token}")
def get_driver_assignment(token: str, db: Session = Depends(get_db)):
    asg = db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == token))
    if not asg:
        raise HTTPException(status_code=404, detail="Assignment link invalid")
    if asg.status in {"REVOKED", "REPLACED", "COMPLETED"}:
        raise HTTPException(status_code=410, detail=f"Assignment link is {asg.status.lower()}")
    if _as_utc(asg.tracking_token_expires_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=410, detail="Assignment link expired")

    sh = db.get(Shipment, asg.shipment_id)
    drv = db.get(Driver, asg.driver_id)
    veh = db.get(Vehicle, asg.vehicle_id)
    wh = db.get(Warehouse, sh.warehouse_id) if sh else None
    lang_meta = SUPPORTED_LANGUAGES.get(drv.preferred_language if drv else "English", SUPPORTED_LANGUAGES["English"])

    return {
        "assignment_id": asg.id,
        "assignment_status": asg.status,
        "driver_response": asg.driver_response,
        "channel_verified": asg.channel_verified,
        "pickup_confirmed": asg.pickup_confirmed,
        "location_consent_granted": asg.location_consent_granted,
        "shipment": {
            "id": sh.id,
            "tracking_id": sh.tracking_id,
            "status": sh.status,
            "pickup_city": sh.pickup_city,
            "delivery_city": sh.delivery_city,
            "parcel_category": sh.parcel_category,
            "parcel_quantity": sh.parcel_quantity,
            "warehouse_name": wh.name if wh else sh.pickup_city,
        }
        if sh
        else None,
        "vehicle": {
            "registration_number": veh.registration_number,
            "vehicle_type": veh.vehicle_type,
        }
        if veh
        else None,
        "driver_language": drv.preferred_language if drv else "English",
        "translation_reviewed": lang_meta["reviewed"],
        "instruction_preview": lang_meta["greeting"],
        "available_languages": [
            {"code": k, "reviewed": v["reviewed"]} for k, v in SUPPORTED_LANGUAGES.items()
        ],
    }


@router.post("/driver/{token}/respond")
def driver_respond(token: str, payload: DriverRespondRequest, db: Session = Depends(get_db)):
    asg = db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == token))
    if not asg or asg.status in {"REVOKED", "REPLACED", "COMPLETED"}:
        raise HTTPException(status_code=410, detail="Assignment link unavailable")
    drv = db.get(Driver, asg.driver_id)
    if payload.language and payload.language in SUPPORTED_LANGUAGES and drv:
        drv.preferred_language = payload.language
    resp = payload.response.upper()
    if resp not in {"ACCEPT", "DECLINE"}:
        raise HTTPException(status_code=400, detail="Response must be ACCEPT or DECLINE")
    asg.driver_response = "ACCEPTED" if resp == "ACCEPT" else "DECLINED"
    if resp == "DECLINE" and drv:
        drv.availability = "AVAILABLE"
        drv.current_shipment_id = None
    db.commit()
    return {"driver_response": asg.driver_response, "language": drv.preferred_language if drv else "English"}


@router.post("/verification/issue")
def issue_pickup_challenge(
    payload: IssueChallengeRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    asg = db.get(DriverAssignment, payload.assignment_id)
    if not asg or asg.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Assignment not found")
    sh = db.get(Shipment, asg.shipment_id)
    drv = db.get(Driver, asg.driver_id)
    auth.ensure_warehouse_access(sh.warehouse_id)

    now = datetime.now(timezone.utc)
    settings = get_settings()
    latest = db.scalar(
        select(VerificationChallenge)
        .where(VerificationChallenge.assignment_id == asg.id)
        .order_by(VerificationChallenge.last_sent_at.desc())
    )
    if latest and latest.status == "PENDING":
        elapsed = (now - _as_utc(latest.last_sent_at)).total_seconds()
        if elapsed < settings.otp_resend_cooldown_seconds and latest.channel == payload.channel:
            raise HTTPException(
                status_code=429,
                detail=f"Resend cooldown active ({int(settings.otp_resend_cooldown_seconds - elapsed)}s remaining)",
            )

    _invalidate_pending_challenges(db, asg.id)

    otp_code = generate_numeric_otp(6)
    qr_nonce = generate_opaque_token(12) if payload.channel == "WAREHOUSE_QR" else None
    chk = VerificationChallenge(
        organization_id=sh.organization_id,
        shipment_id=sh.id,
        assignment_id=asg.id,
        driver_id=drv.id,
        channel=payload.channel,
        language=payload.language,
        otp_hash=hash_secret_token(otp_code),
        qr_nonce_hash=hash_secret_token(qr_nonce) if qr_nonce else None,
        status="PENDING",
        max_attempts=settings.otp_max_attempts,
        resend_count=(latest.resend_count + 1) if latest else 0,
        last_sent_at=now,
        expires_at=now + timedelta(seconds=settings.otp_ttl_seconds),
    )
    db.add(chk)
    db.flush()
    if sh.status in {"DRIVER_ASSIGNED", "VERIFICATION_FAILED"}:
        sh.status = "OTP_VERIFICATION_PENDING"

    if drv.mobile:
        db.add(
            DevEmail(
                to_email=f"sms:{drv.mobile}",
                subject=f"LogiCore {payload.channel} Challenge ({sh.tracking_id})",
                body_text=(
                    f"[{payload.language}] Shipment {sh.tracking_id}: verification code {otp_code}. "
                    f"Link: /driver/verify/{asg.tracking_token}"
                ),
                action_url=f"/driver/verify/{asg.tracking_token}",
                meta_json={"channel": payload.channel, "challenge_id": chk.id},
            )
        )

    write_audit(
        db,
        scope="COMPANY",
        organization_id=sh.organization_id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="VERIFICATION_CHALLENGE_ISSUED",
        entity_type="VERIFICATION",
        entity_id=chk.id,
        summary=f"Issued 6-digit challenge via {payload.channel} ({payload.language}) for {sh.tracking_id}",
    )
    db.commit()

    # Never expose plaintext live code in production; return only in dev/test simulator payload
    return {
        "challenge_id": chk.id,
        "channel": chk.channel,
        "language": chk.language,
        "expires_at": chk.expires_at.isoformat(),
        "dev_simulated_code": otp_code if settings.environment in {"development", "test"} else None,
        "dev_simulated_qr_token": f"{chk.id}:{qr_nonce}"
        if qr_nonce and settings.environment in {"development", "test"}
        else None,
    }


@router.post("/driver/{token}/verify")
def driver_verify_code(token: str, payload: DriverVerifyOtpRequest, db: Session = Depends(get_db)):
    asg = db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == token))
    if not asg or asg.status in {"REVOKED", "REPLACED", "COMPLETED"}:
        raise HTTPException(status_code=410, detail="Assignment link unavailable")

    if asg.driver_response != "ACCEPTED":
        asg.driver_response = "ACCEPTED"

    chk = db.scalar(
        select(VerificationChallenge)
        .where(
            VerificationChallenge.assignment_id == asg.id,
            VerificationChallenge.status == "PENDING",
        )
        .order_by(VerificationChallenge.last_sent_at.desc())
    )
    if not chk:
        raise HTTPException(status_code=404, detail="No active verification challenge found")

    now = datetime.now(timezone.utc)
    if _as_utc(chk.expires_at) <= now:
        chk.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=410, detail="Verification challenge expired")

    chk.attempts += 1
    if hash_secret_token(payload.code.strip()) != chk.otp_hash:
        if chk.attempts >= chk.max_attempts:
            chk.status = "LOCKED"
            sh = db.get(Shipment, asg.shipment_id)
            if sh:
                sh.status = "VERIFICATION_FAILED"
        db.commit()
        raise HTTPException(
            status_code=400,
            detail=f"Incorrect code ({chk.max_attempts - chk.attempts} attempts remaining)",
        )

    chk.status = "VERIFIED"
    chk.verified_at = now
    chk.verified_method = chk.channel
    asg.channel_verified = True
    db.commit()
    return {
        "channel_verified": True,
        "verified_method": chk.verified_method,
        "pickup_confirmed": asg.pickup_confirmed,
    }


@router.post("/driver/{token}/confirm-pickup")
def driver_confirm_pickup(token: str, payload: ConfirmPickupRequest, db: Session = Depends(get_db)):
    """Step 4: Explicit physical consignment & vehicle handoff confirmation (distinct from channel verification)."""
    asg = db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == token))
    if not asg or asg.status in {"REVOKED", "REPLACED", "COMPLETED"}:
        raise HTTPException(status_code=410, detail="Assignment unavailable")
    if asg.driver_response != "ACCEPTED":
        raise HTTPException(status_code=400, detail="Driver must accept assignment first")
    if not asg.channel_verified:
        raise HTTPException(
            status_code=403,
            detail="Channel verification or approved two-person exception required before releasing cargo",
        )
    if not (payload.consignment_ok and payload.vehicle_ok):
        raise HTTPException(status_code=400, detail="Both consignment and vehicle checks must pass")

    sh = db.get(Shipment, asg.shipment_id)
    drv = db.get(Driver, asg.driver_id)
    asg.pickup_confirmed = True
    _activate_handover_if_applicable(db, sh, asg, drv)
    sh.status = "PICKUP_CONFIRMED"
    db.add(
        ShipmentEvent(
            organization_id=sh.organization_id,
            shipment_id=sh.id,
            event_type="PICKUP_CONFIRMED",
            title="Pickup Confirmed",
            description=f"Consignment and vehicle verified silently/assistively by {drv.full_name}.",
            actor=drv.full_name,
        )
    )
    db.commit()
    return {"pickup_confirmed": True, "shipment_status": sh.status, "assignment_status": asg.status}


@router.post("/driver/{token}/dtmf")
def process_dtmf_keypad(token: str, payload: DtmfEventRequest, db: Session = Depends(get_db)):
    """Channel B: Opt-in Multilingual Voice & DTMF keypad flow (1=Accept, 2=Decline, 3=Repeat, 4=Language, 5=Help)."""
    asg = db.scalar(select(DriverAssignment).where(DriverAssignment.tracking_token == token))
    if not asg:
        raise HTTPException(status_code=404, detail="Assignment not found")
    drv = db.get(Driver, asg.driver_id)
    digit = payload.digit.strip()

    if digit == "1":
        asg.driver_response = "ACCEPTED"
        # Answering or pressing 1 alone never confirms pickup or releases cargo
        if payload.feature_phone_code:
            res = driver_verify_code(token, DriverVerifyOtpRequest(code=payload.feature_phone_code), db)
            return {"action": "ACCEPTED_AND_VERIFIED", **res}
        db.commit()
        return {"action": "ACCEPTED", "pickup_confirmed": False, "next": "Enter feature-phone pickup code or verify silently"}
    if digit == "2":
        asg.driver_response = "DECLINED"
        db.commit()
        return {"action": "DECLINED", "pickup_confirmed": False}
    if digit == "3":
        return {"action": "REPEAT_INSTRUCTIONS", "language": drv.preferred_language if drv else "English"}
    if digit == "4":
        langs = list(SUPPORTED_LANGUAGES.keys())
        curr = drv.preferred_language if drv and drv.preferred_language in langs else "English"
        nxt = langs[(langs.index(curr) + 1) % len(langs)]
        if drv:
            drv.preferred_language = nxt
            db.commit()
        return {"action": "LANGUAGE_SWITCHED", "language": nxt}
    if digit == "5":
        return {"action": "ASSISTANCE_REQUESTED", "message": "Dispatch supervisor notified; silent web link also active"}
    return {"action": "INVALID_DIGIT", "message": "Invalid digit. Press 1 Accept, 2 Decline, 3 Repeat, 4 Language, 5 Help."}


@router.post("/verification/inbound-message")
def inbound_sms_whatsapp(payload: InboundSmsWhatsAppRequest, db: Session = Depends(get_db)):
    """Channel C: SMS-only & WhatsApp interactive responses (delivery receipt != auth factor)."""
    asg = db.get(DriverAssignment, payload.assignment_id)
    if not asg:
        raise HTTPException(status_code=404, detail="Assignment not found")
    act = payload.action.upper()
    if act == "ACCEPT":
        asg.driver_response = "ACCEPTED"
        if payload.code:
            return driver_verify_code(asg.tracking_token, DriverVerifyOtpRequest(code=payload.code), db)
        db.commit()
        return {"driver_response": "ACCEPTED", "channel_verified": asg.channel_verified}
    if act == "DECLINE":
        asg.driver_response = "DECLINED"
        db.commit()
        return {"driver_response": "DECLINED"}
    return {"action": "HELP_LOGGED"}


@router.post("/verification/qr-verify")
def verify_warehouse_qr(payload: QrVerifyRequest, db: Session = Depends(get_db)):
    """Channel D: Time-limited, single-use QR bound to shipment, assignment, vehicle, warehouse."""
    if ":" not in payload.qr_token:
        raise HTTPException(status_code=400, detail="Malformed QR token")
    chk_id, raw_nonce = payload.qr_token.split(":", 1)
    chk = db.get(VerificationChallenge, chk_id)
    if not chk or chk.channel != "WAREHOUSE_QR" or chk.status != "PENDING":
        raise HTTPException(status_code=410, detail="QR challenge unavailable or already used")
    if _as_utc(chk.expires_at) <= datetime.now(timezone.utc):
        chk.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=410, detail="QR challenge expired")
    if not chk.qr_nonce_hash or hash_secret_token(raw_nonce) != chk.qr_nonce_hash:
        raise HTTPException(status_code=403, detail="Invalid QR signature")

    # QR must pair with a channel code or supervised verification
    if payload.channel_code:
        if hash_secret_token(payload.channel_code.strip()) != chk.otp_hash:
            raise HTTPException(status_code=403, detail="Short code mismatch")
    elif not payload.supervised_staff_verified:
        raise HTTPException(status_code=403, detail="Pair QR scan with channel code or supervised check")

    asg = db.get(DriverAssignment, chk.assignment_id)
    chk.status = "VERIFIED"
    chk.verified_at = datetime.now(timezone.utc)
    chk.verified_method = "WAREHOUSE_QR"
    asg.driver_response = "ACCEPTED"
    asg.channel_verified = True
    db.commit()
    return {"channel_verified": True, "verified_method": "WAREHOUSE_QR"}


@router.post("/verification/exceptions/request")
def request_accessible_exception(
    payload: RequestExceptionRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    """Channel E (Step 1): Employee verifies physical identity/vehicle & records driver acknowledgement."""
    asg = db.get(DriverAssignment, payload.assignment_id)
    if not asg or asg.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Assignment not found")
    sh = db.get(Shipment, asg.shipment_id)
    auth.ensure_warehouse_access(sh.warehouse_id)

    exc = ExceptionApproval(
        organization_id=sh.organization_id,
        shipment_id=sh.id,
        assignment_id=asg.id,
        requested_by_user_id=auth.user.id,
        reason=payload.reason,
        driver_acknowledgement=payload.driver_acknowledgement,
        offline_captured=payload.offline_captured,
        status="PENDING",
    )
    db.add(exc)
    db.flush()
    write_audit(
        db,
        scope="COMPANY",
        organization_id=sh.organization_id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="EXCEPTION_APPROVAL_REQUESTED",
        entity_type="EXCEPTION",
        entity_id=exc.id,
        reason=payload.reason,
        summary=f"Requested two-person accessible pickup exception for {sh.tracking_id}",
    )
    db.commit()
    return {"exception_id": exc.id, "status": exc.status}


@router.post("/verification/exceptions/{exception_id}/decide")
def decide_accessible_exception(
    exception_id: str,
    payload: DecideExceptionRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER"])
    ),
    db: Session = Depends(get_db),
):
    """Channel E (Step 2): A DIFFERENT authorised manager approves or rejects. No dispatcher self-approval."""
    exc = db.get(ExceptionApproval, exception_id)
    if not exc or exc.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Exception request not found")
    if exc.requested_by_user_id == auth.user.id:
        raise HTTPException(
            status_code=403,
            detail="Two-person rule violation: requester cannot approve their own exception",
        )
    sh = db.get(Shipment, exc.shipment_id)
    auth.ensure_warehouse_access(sh.warehouse_id)

    decision = payload.decision.upper()
    if decision not in {"APPROVED", "REJECTED"}:
        raise HTTPException(status_code=400, detail="Decision must be APPROVED or REJECTED")

    exc.status = decision
    exc.approved_by_user_id = auth.user.id
    exc.decision_notes = payload.notes
    exc.decided_at = datetime.now(timezone.utc)

    asg = db.get(DriverAssignment, exc.assignment_id)
    drv = db.get(Driver, asg.driver_id)
    if decision == "APPROVED":
        asg.driver_response = "ACCEPTED"
        asg.channel_verified = True
        asg.pickup_confirmed = True
        _activate_handover_if_applicable(db, sh, asg, drv)
        sh.status = "PICKUP_CONFIRMED"
        db.add(
            ShipmentEvent(
                organization_id=sh.organization_id,
                shipment_id=sh.id,
                event_type="PICKUP_CONFIRMED",
                title="Approved Exception Pickup",
                description=f"Two-person accessible exception approved by {auth.user.full_name} ({exc.reason}).",
                actor=auth.user.full_name,
            )
        )

    write_audit(
        db,
        scope="COMPANY",
        organization_id=sh.organization_id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action=f"EXCEPTION_{decision}",
        entity_type="EXCEPTION",
        entity_id=exc.id,
        summary=f"{decision} accessible exception {exc.id} on {sh.tracking_id}",
    )
    db.commit()
    return {
        "exception_id": exc.id,
        "status": exc.status,
        "verification_badge": "Approved exception" if decision == "APPROVED" else "Rejected",
        "shipment_status": sh.status,
    }


@router.post("/webhooks/{channel}")
async def signed_provider_callback(
    channel: str,
    request: Request,
    x_logicore_signature: str | None = Header(default=None),
    x_idempotency_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    raw = await request.body()
    if not x_logicore_signature or not verify_webhook_signature(raw, x_logicore_signature):
        raise HTTPException(status_code=401, detail="Invalid webhook HMAC signature")
    idem = x_idempotency_key or hash_secret_token(raw.decode("utf-8", errors="ignore"))
    existing = db.scalar(
        select(ProviderCallbackLog).where(ProviderCallbackLog.idempotency_key == idem)
    )
    if existing:
        return {"ok": True, "deduplicated": True, "callback_id": existing.id}

    data = await request.json()
    cb = ProviderCallbackLog(
        provider=str(data.get("provider", "SIMULATED")),
        idempotency_key=idem,
        channel=channel.upper(),
        payload_json=data,
    )
    db.add(cb)
    db.commit()
    return {"ok": True, "deduplicated": False, "callback_id": cb.id}
