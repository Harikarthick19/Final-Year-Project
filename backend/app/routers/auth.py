from __future__ import annotations

import hmac
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database import get_db
from backend.app.models import (
    DevEmail,
    Invitation,
    Membership,
    Organization,
    User,
    UserSession,
)
from backend.app.rbac import compute_effective_permissions, write_audit
from backend.app.security import (
    create_access_jwt,
    decode_access_jwt,
    generate_mfa_secret,
    generate_opaque_token,
    get_mfa_provisioning_uri,
    hash_password,
    hash_secret_token,
    verify_mfa_code,
    verify_password,
)


router = APIRouter(prefix="/api/auth", tags=["Authentication & Invitations"])


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    organization_id: str | None = None


class MfaVerifyRequest(BaseModel):
    mfa_token: str
    code: str = Field(min_length=4, max_length=8)
    organization_id: str | None = None


class SwitchOrgRequest(BaseModel):
    organization_id: str


class AcceptInvitationRequest(BaseModel):
    full_name: str | None = None
    password: str = Field(min_length=8)
    enable_mfa: bool = True
    mfa_code: str | None = None


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _active_memberships_payload(db: Session, user_id: str) -> list[dict]:
    rows = db.scalars(
        select(Membership).where(
            Membership.user_id == user_id,
            Membership.status == "ACTIVE",
        )
    ).all()
    out: list[dict] = []
    for m in rows:
        org = db.get(Organization, m.organization_id)
        if not org or not org.active:
            continue
        out.append(
            {
                "membership_id": m.id,
                "organization_id": org.id,
                "organization_name": org.name,
                "organization_slug": org.slug,
                "role": m.role,
                "allowed_warehouse_ids": m.allowed_warehouse_ids or [],
                "can_invite_staff": m.can_invite_staff,
                "effective_permissions": compute_effective_permissions(
                    m.role, m.can_invite_staff, m.allowed_warehouse_ids
                ),
            }
        )
    return out


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower().strip()))
    if not user or not user.active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    memberships = _active_memberships_payload(db, user.id)
    if not memberships and not user.is_platform_super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active company membership found (account may be suspended or deactivated)",
        )

    selected_org_id = payload.organization_id
    if selected_org_id:
        valid_ids = {m["organization_id"] for m in memberships}
        if selected_org_id not in valid_ids and not user.is_platform_super_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Requested organization membership is unavailable",
            )
    elif len(memberships) == 1 and not user.is_platform_super_admin:
        selected_org_id = memberships[0]["organization_id"]

    settings = get_settings()
    jti = generate_opaque_token(16)
    session = UserSession(
        user_id=user.id,
        active_org_id=selected_org_id,
        token_jti=jti,
        mfa_verified=not user.mfa_enabled,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=settings.session_ttl_minutes),
    )
    db.add(session)
    db.flush()

    if user.mfa_enabled:
        pending_jwt = create_access_jwt(
            user_id=user.id,
            session_id=session.id,
            jti=jti,
            active_org_id=selected_org_id,
            mfa_verified=False,
            ttl_minutes=10,
        )
        write_audit(
            db,
            scope="PLATFORM" if user.is_platform_super_admin else "COMPANY",
            organization_id=selected_org_id,
            actor_id=user.id,
            actor_name=user.full_name,
            actor_role="PLATFORM_SUPER_ADMIN"
            if user.is_platform_super_admin
            else (memberships[0]["role"] if memberships else "USER"),
            action="AUTH_MFA_CHALLENGE_ISSUED",
            entity_type="AUTH",
            entity_id=session.id,
            summary=f"MFA challenge issued for {user.email}",
        )
        db.commit()
        return {
            "mfa_required": True,
            "mfa_token": pending_jwt,
            "memberships": memberships,
            "is_platform_super_admin": user.is_platform_super_admin,
        }

    access_token = create_access_jwt(
        user_id=user.id,
        session_id=session.id,
        jti=jti,
        active_org_id=selected_org_id,
        mfa_verified=True,
    )
    write_audit(
        db,
        scope="PLATFORM" if user.is_platform_super_admin else "COMPANY",
        organization_id=selected_org_id,
        actor_id=user.id,
        actor_name=user.full_name,
        actor_role="PLATFORM_SUPER_ADMIN"
        if user.is_platform_super_admin
        else (memberships[0]["role"] if memberships else "USER"),
        action="AUTH_SESSION_ESTABLISHED",
        entity_type="AUTH",
        entity_id=session.id,
        summary=f"Session established for {user.email}",
    )
    db.commit()
    return {
        "mfa_required": False,
        "access_token": access_token,
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "mfa_enabled": user.mfa_enabled,
            "is_platform_super_admin": user.is_platform_super_admin,
        },
        "active_organization_id": selected_org_id,
        "memberships": memberships,
    }


@router.post("/mfa/verify")
def verify_mfa(payload: MfaVerifyRequest, db: Session = Depends(get_db)):
    try:
        claims = decode_access_jwt(payload.mfa_token)
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired MFA token") from exc

    user = db.get(User, claims.get("sub"))
    session = db.get(UserSession, claims.get("sid"))
    if not user or not session or session.revoked_at is not None:
        raise HTTPException(status_code=401, detail="Session unavailable")

    if not user.mfa_secret or not verify_mfa_code(user.mfa_secret, payload.code):
        raise HTTPException(status_code=401, detail="Invalid MFA code")

    memberships = _active_memberships_payload(db, user.id)
    target_org = payload.organization_id or session.active_org_id
    if target_org and not user.is_platform_super_admin:
        if target_org not in {m["organization_id"] for m in memberships}:
            raise HTTPException(status_code=403, detail="Organization membership unavailable")

    session.mfa_verified = True
    session.active_org_id = target_org
    access_token = create_access_jwt(
        user_id=user.id,
        session_id=session.id,
        jti=session.token_jti,
        active_org_id=target_org,
        mfa_verified=True,
    )
    write_audit(
        db,
        scope="PLATFORM" if user.is_platform_super_admin else "COMPANY",
        organization_id=target_org,
        actor_id=user.id,
        actor_name=user.full_name,
        actor_role="PLATFORM_SUPER_ADMIN"
        if user.is_platform_super_admin
        else (memberships[0]["role"] if memberships else "USER"),
        action="AUTH_MFA_VERIFIED",
        entity_type="AUTH",
        entity_id=session.id,
        summary=f"MFA verified for {user.email}",
    )
    db.commit()
    return {
        "access_token": access_token,
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "mfa_enabled": user.mfa_enabled,
            "is_platform_super_admin": user.is_platform_super_admin,
        },
        "active_organization_id": target_org,
        "memberships": memberships,
    }


@router.get("/me")
def get_me(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    claims = decode_access_jwt(authorization.split(" ", 1)[1].strip())
    session = db.get(UserSession, claims.get("sid"))
    user = db.get(User, claims.get("sub"))
    if not user or not session or session.revoked_at is not None or not session.mfa_verified:
        raise HTTPException(status_code=401, detail="Session invalid or revoked")
    memberships = _active_memberships_payload(db, user.id)
    return {
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "mfa_enabled": user.mfa_enabled,
            "is_platform_super_admin": user.is_platform_super_admin,
        },
        "active_organization_id": session.active_org_id,
        "memberships": memberships,
    }


@router.post("/switch-org")
def switch_organization(
    payload: SwitchOrgRequest,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    claims = decode_access_jwt(authorization.split(" ", 1)[1].strip())
    session = db.get(UserSession, claims.get("sid"))
    user = db.get(User, claims.get("sub"))
    if not user or not session or session.revoked_at is not None or not session.mfa_verified:
        raise HTTPException(status_code=401, detail="Session invalid")

    memberships = _active_memberships_payload(db, user.id)
    if payload.organization_id not in {m["organization_id"] for m in memberships}:
        raise HTTPException(status_code=403, detail="Not a verified active member of organization")

    session.active_org_id = payload.organization_id
    new_token = create_access_jwt(
        user_id=user.id,
        session_id=session.id,
        jti=session.token_jti,
        active_org_id=payload.organization_id,
        mfa_verified=True,
    )
    db.commit()
    return {
        "access_token": new_token,
        "active_organization_id": payload.organization_id,
        "memberships": memberships,
    }


@router.post("/logout")
def logout(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    if authorization and authorization.lower().startswith("bearer "):
        try:
            claims = decode_access_jwt(authorization.split(" ", 1)[1].strip())
            session = db.get(UserSession, claims.get("sid"))
            if session and session.revoked_at is None:
                session.revoked_at = datetime.now(timezone.utc)
                session.revoked_reason = "USER_LOGOUT"
                db.commit()
        except Exception:
            pass
    return {"ok": True}


@router.get("/invitations/{token}")
def inspect_invitation(token: str, db: Session = Depends(get_db)):
    token_hash = hash_secret_token(token)
    inv = db.scalar(select(Invitation).where(Invitation.token_hash == token_hash))
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation link is invalid")
    now = datetime.now(timezone.utc)
    if inv.status == "PENDING" and _as_utc(inv.expires_at) <= now:
        inv.status = "EXPIRED"
        db.commit()
    if inv.status != "PENDING":
        raise HTTPException(status_code=410, detail=f"Invitation is {inv.status.lower()}")
    org = db.get(Organization, inv.organization_id)
    existing_user = db.scalar(select(User).where(User.email == inv.email.lower()))
    mfa_preview_secret = (
        existing_user.mfa_secret if existing_user and existing_user.mfa_secret else generate_mfa_secret()
    )
    return {
        "id": inv.id,
        "organization_id": inv.organization_id,
        "organization_name": org.name if org else "Unknown",
        "email": inv.email,
        "full_name": inv.full_name,
        "employee_id": inv.employee_id,
        "role": inv.role,
        "allowed_warehouse_ids": inv.allowed_warehouse_ids,
        "already_registered": existing_user is not None,
        "expires_at": inv.expires_at.isoformat(),
        "suggested_mfa_secret": mfa_preview_secret,
        "mfa_provisioning_uri": get_mfa_provisioning_uri(mfa_preview_secret, inv.email),
    }


@router.post("/invitations/{token}/accept")
def accept_invitation(
    token: str,
    payload: AcceptInvitationRequest,
    db: Session = Depends(get_db),
):
    token_hash = hash_secret_token(token)
    inv = db.scalar(select(Invitation).where(Invitation.token_hash == token_hash))
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found")

    now = datetime.now(timezone.utc)
    if inv.status == "PENDING" and _as_utc(inv.expires_at) <= now:
        inv.status = "EXPIRED"
        db.commit()
    if inv.status != "PENDING":
        raise HTTPException(status_code=410, detail=f"Invitation is {inv.status.lower()}")

    org = db.get(Organization, inv.organization_id)
    if not org or not org.active:
        raise HTTPException(status_code=403, detail="Organization is inactive or suspended")

    email_norm = inv.email.lower().strip()
    user = db.scalar(select(User).where(User.email == email_norm))
    if user is None:
        mfa_secret = generate_mfa_secret() if payload.enable_mfa else None
        user = User(
            full_name=(payload.full_name or inv.full_name).strip(),
            email=email_norm,
            password_hash=hash_password(payload.password),
            mfa_secret=mfa_secret,
            mfa_enabled=payload.enable_mfa,
            is_platform_super_admin=False,
        )
        db.add(user)
        db.flush()
    else:
        if not verify_password(payload.password, user.password_hash):
            raise HTTPException(
                status_code=403,
                detail="Account already exists for this email; enter your existing account password to accept this membership",
            )
        if payload.enable_mfa and not user.mfa_enabled:
            user.mfa_secret = user.mfa_secret or generate_mfa_secret()
            user.mfa_enabled = True

    existing_mem = db.scalar(
        select(Membership).where(
            Membership.organization_id == inv.organization_id,
            Membership.user_id == user.id,
        )
    )
    if existing_mem:
        existing_mem.role = inv.role
        existing_mem.allowed_warehouse_ids = inv.allowed_warehouse_ids
        existing_mem.can_invite_staff = inv.can_invite_staff
        existing_mem.status = "ACTIVE"
        membership = existing_mem
    else:
        membership = Membership(
            organization_id=inv.organization_id,
            user_id=user.id,
            employee_id=inv.employee_id,
            official_email=email_norm,
            mobile=inv.mobile,
            department=inv.department,
            designation=inv.designation,
            role=inv.role,
            allowed_warehouse_ids=inv.allowed_warehouse_ids,
            can_invite_staff=inv.can_invite_staff,
            status="ACTIVE",
            invited_by_user_id=inv.inviter_user_id,
        )
        db.add(membership)

    inv.status = "ACCEPTED"
    inv.accepted_at = now
    write_audit(
        db,
        scope="COMPANY",
        organization_id=inv.organization_id,
        actor_id=user.id,
        actor_name=user.full_name,
        actor_role=inv.role,
        action="INVITATION_ACCEPTED",
        entity_type="MEMBERSHIP",
        entity_id=inv.id,
        summary=f"{user.email} accepted invitation as {inv.role} in {org.name}",
    )
    db.commit()
    return {
        "ok": True,
        "user_id": user.id,
        "organization_id": org.id,
        "role": inv.role,
        "mfa_enabled": user.mfa_enabled,
        "mfa_secret": user.mfa_secret,
        "mfa_provisioning_uri": (
            get_mfa_provisioning_uri(user.mfa_secret, user.email)
            if user.mfa_secret
            else None
        ),
    }


@router.get("/dev-inbox")
def list_dev_inbox(
    email: str | None = None,
    db: Session = Depends(get_db),
):
    """Development-only local email inbox for invitation & reset verification."""
    settings = get_settings()
    if settings.environment not in {"development", "test"}:
        raise HTTPException(status_code=404, detail="Not available outside development")
    stmt = select(DevEmail).order_by(DevEmail.created_at.desc())
    if email:
        stmt = stmt.where(DevEmail.to_email == email.lower().strip())
    items = db.scalars(stmt.limit(100)).all()
    return [
        {
            "id": e.id,
            "to_email": e.to_email,
            "subject": e.subject,
            "body_text": e.body_text,
            "action_url": e.action_url,
            "meta": e.meta_json,
            "created_at": e.created_at.isoformat(),
        }
        for e in items
    ]


@router.post("/local-bridge")
def local_operator_bridge(
    request: Request,
    x_local_bridge_proof: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    """Loopback-only development bridge for MacBook dashboard Voice Connect controls."""
    settings = get_settings()
    if settings.environment not in {"development", "test"}:
        raise HTTPException(status_code=404, detail="Unavailable outside development")
    client_host = request.client.host if request.client else ""
    if client_host not in {"127.0.0.1", "::1", "localhost", "testclient"}:
        raise HTTPException(status_code=403, detail="Loopback operator access only")
    expected_proof = hash_secret_token("logicore-local-bridge-2026")
    if not x_local_bridge_proof or not hmac.compare_digest(x_local_bridge_proof.strip(), expected_proof):
        raise HTTPException(status_code=403, detail="Invalid bridge proof")

    org = db.scalar(select(Organization).where(Organization.active.is_(True)).order_by(Organization.created_at.asc()))
    if not org:
        org = Organization(
            id="org_logicore_01",
            name="LogiCore Freight Logistics",
            slug="logicore-freight",
            region="Tamil Nadu, India",
            subscription_tier="ENTERPRISE",
            active=True,
        )
        db.add(org)
        db.flush()

    user = db.scalar(select(User).where(User.email == "nithish@logicore.example"))
    if not user:
        user = User(
            id="usr_ops_01",
            full_name="Nithish",
            email="nithish@logicore.example",
            password_hash=hash_password(generate_opaque_token(16)),
            mfa_enabled=False,
            active=True,
        )
        db.add(user)
        db.flush()

    mem = db.scalar(
        select(Membership).where(
            Membership.organization_id == org.id,
            Membership.user_id == user.id,
        )
    )
    if not mem:
        mem = Membership(
            organization_id=org.id,
            user_id=user.id,
            employee_id="EMP-001",
            official_email=user.email,
            role="OPERATIONS_MANAGER",
            allowed_warehouse_ids=[],
            status="ACTIVE",
        )
        db.add(mem)
        db.flush()

    jti = generate_opaque_token(24)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.session_ttl_minutes)
    sess = UserSession(
        user_id=user.id,
        active_org_id=org.id,
        token_jti=jti,
        mfa_verified=True,
        expires_at=expires_at,
    )
    db.add(sess)
    db.flush()
    access_token = create_access_jwt(
        user_id=user.id,
        session_id=sess.id,
        jti=jti,
        active_org_id=org.id,
        mfa_verified=True,
    )
    db.commit()
    return {
        "access_token": access_token,
        "organization_id": org.id,
        "organization_name": org.name,
        "user": {"id": user.id, "full_name": user.full_name, "role": mem.role},
    }
