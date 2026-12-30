from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database import get_db
from backend.app.models import (
    AuditLog,
    DevEmail,
    Invitation,
    Membership,
    Organization,
    Shipment,
    SupportAccessGrant,
    UserSession,
)
from backend.app.rbac import AuthContext, require_platform_super_admin, write_audit
from backend.app.security import generate_opaque_token, hash_secret_token


router = APIRouter(prefix="/api/platform", tags=["Platform Super Admin"])


class CreateOrgRequest(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    slug: str = Field(min_length=2, max_length=100)
    region: str = "Tamil Nadu, India"
    subscription_tier: str = "ENTERPRISE"
    owner_name: str = Field(min_length=2)
    owner_email: EmailStr
    owner_employee_id: str = "EMP-OWN-001"


class InviteOwnerRequest(BaseModel):
    owner_name: str = Field(min_length=2)
    owner_email: EmailStr
    owner_employee_id: str = "EMP-OWN-002"


class UpdateOrgSubscriptionRequest(BaseModel):
    subscription_tier: str
    subscription_status: str
    active: bool = True


class CreateSupportGrantRequest(BaseModel):
    organization_id: str
    reason: str = Field(min_length=5, max_length=255)
    scope: str = "READ_DIAGNOSTICS"
    duration_minutes: int = Field(default=30, ge=5, le=240)


@router.get("/overview")
def platform_overview(
    auth: AuthContext = Depends(require_platform_super_admin),
    db: Session = Depends(get_db),
):
    orgs = db.scalars(select(Organization).order_by(Organization.created_at.desc())).all()
    total_memberships = db.scalar(select(func.count(Membership.id))) or 0
    active_sessions = (
        db.scalar(
            select(func.count(UserSession.id)).where(UserSession.revoked_at.is_(None))
        )
        or 0
    )
    # Deliberately returns only aggregate platform metadata, never cargo or employee PII
    return {
        "operator": auth.user.email,
        "organizations": [
            {
                "id": o.id,
                "name": o.name,
                "slug": o.slug,
                "region": o.region,
                "subscription_tier": o.subscription_tier,
                "subscription_status": o.subscription_status,
                "active": o.active,
                "created_at": o.created_at.isoformat(),
            }
            for o in orgs
        ],
        "usage": {
            "total_organizations": len(orgs),
            "active_organizations": sum(1 for o in orgs if o.active),
            "total_memberships": total_memberships,
            "active_sessions": active_sessions,
        },
        "system_health": {
            "api_status": "HEALTHY",
            "database": "CONNECTED",
            "environment": get_settings().environment,
        },
    }


@router.post("/organizations")
def create_organization_and_invite_owner(
    payload: CreateOrgRequest,
    auth: AuthContext = Depends(require_platform_super_admin),
    db: Session = Depends(get_db),
):
    slug = payload.slug.lower().strip()
    if db.scalar(select(Organization).where(Organization.slug == slug)):
        raise HTTPException(status_code=409, detail="Organization slug already exists")

    org = Organization(
        name=payload.name.strip(),
        slug=slug,
        region=payload.region,
        subscription_tier=payload.subscription_tier,
        subscription_status="ACTIVE",
        active=True,
    )
    db.add(org)
    db.flush()

    raw_token = generate_opaque_token(24)
    settings = get_settings()
    inv = Invitation(
        organization_id=org.id,
        inviter_user_id=auth.user.id,
        email=payload.owner_email.lower().strip(),
        full_name=payload.owner_name.strip(),
        employee_id=payload.owner_employee_id.strip(),
        department="Executive",
        designation="Organization Owner",
        role="ORG_OWNER",
        allowed_warehouse_ids=[],
        can_invite_staff=True,
        token_hash=hash_secret_token(raw_token),
        status="PENDING",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=settings.invite_ttl_hours),
    )
    db.add(inv)
    db.flush()

    action_url = f"/invite/{raw_token}"
    db.add(
        DevEmail(
            to_email=inv.email,
            subject=f"LogiCore Owner Invitation — {org.name}",
            body_text=(
                f"You have been invited as Organization Owner for {org.name}. "
                f"Open {action_url} to choose your private password and enrol in MFA."
            ),
            action_url=action_url,
            meta_json={"organization_id": org.id, "invitation_id": inv.id, "role": "ORG_OWNER"},
        )
    )
    write_audit(
        db,
        scope="PLATFORM",
        organization_id=org.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role="PLATFORM_SUPER_ADMIN",
        action="ORGANIZATION_CREATED_OWNER_INVITED",
        entity_type="ORGANIZATION",
        entity_id=org.id,
        summary=f"Created organization {org.name} and invited owner {inv.email}",
    )
    db.commit()
    return {
        "organization": {
            "id": org.id,
            "name": org.name,
            "slug": org.slug,
            "subscription_tier": org.subscription_tier,
        },
        "owner_invitation": {
            "id": inv.id,
            "email": inv.email,
            "status": inv.status,
            "expires_at": inv.expires_at.isoformat(),
            "dev_action_url": action_url if settings.environment in {"development", "test"} else None,
        },
    }


@router.post("/organizations/{org_id}/invite-owner")
def invite_additional_owner(
    org_id: str,
    payload: InviteOwnerRequest,
    auth: AuthContext = Depends(require_platform_super_admin),
    db: Session = Depends(get_db),
):
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    raw_token = generate_opaque_token(24)
    settings = get_settings()
    inv = Invitation(
        organization_id=org.id,
        inviter_user_id=auth.user.id,
        email=payload.owner_email.lower().strip(),
        full_name=payload.owner_name.strip(),
        employee_id=payload.owner_employee_id.strip(),
        department="Executive",
        designation="Organization Owner",
        role="ORG_OWNER",
        allowed_warehouse_ids=[],
        can_invite_staff=True,
        token_hash=hash_secret_token(raw_token),
        status="PENDING",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=settings.invite_ttl_hours),
    )
    db.add(inv)
    db.flush()
    action_url = f"/invite/{raw_token}"
    db.add(
        DevEmail(
            to_email=inv.email,
            subject=f"LogiCore Owner Invitation — {org.name}",
            body_text=f"Accept owner invitation at {action_url}.",
            action_url=action_url,
            meta_json={"organization_id": org.id, "invitation_id": inv.id, "role": "ORG_OWNER"},
        )
    )
    write_audit(
        db,
        scope="PLATFORM",
        organization_id=org.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role="PLATFORM_SUPER_ADMIN",
        action="OWNER_INVITED",
        entity_type="INVITATION",
        entity_id=inv.id,
        summary=f"Invited owner {inv.email} for {org.name}",
    )
    db.commit()
    return {"invitation_id": inv.id, "dev_action_url": action_url}


@router.patch("/organizations/{org_id}")
def update_organization_status(
    org_id: str,
    payload: UpdateOrgSubscriptionRequest,
    auth: AuthContext = Depends(require_platform_super_admin),
    db: Session = Depends(get_db),
):
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    org.subscription_tier = payload.subscription_tier
    org.subscription_status = payload.subscription_status
    org.active = payload.active
    org.suspended_at = None if payload.active else datetime.now(timezone.utc)
    if not payload.active:
        sessions = db.scalars(
            select(UserSession).where(
                UserSession.active_org_id == org.id,
                UserSession.revoked_at.is_(None),
            )
        ).all()
        for ses in sessions:
            ses.revoked_at = datetime.now(timezone.utc)
            ses.revoked_reason = "ORGANIZATION_SUSPENDED"
    write_audit(
        db,
        scope="PLATFORM",
        organization_id=org.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role="PLATFORM_SUPER_ADMIN",
        action="ORGANIZATION_UPDATED",
        entity_type="ORGANIZATION",
        entity_id=org.id,
        summary=f"Updated {org.name}: active={org.active}, tier={org.subscription_tier}",
    )
    db.commit()
    return {"ok": True, "active": org.active}


@router.post("/support-grants")
def issue_scoped_support_grant(
    payload: CreateSupportGrantRequest,
    auth: AuthContext = Depends(require_platform_super_admin),
    db: Session = Depends(get_db),
):
    org = db.get(Organization, payload.organization_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    grant = SupportAccessGrant(
        operator_user_id=auth.user.id,
        organization_id=org.id,
        reason=payload.reason,
        scope=payload.scope,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=payload.duration_minutes),
    )
    db.add(grant)
    db.flush()
    write_audit(
        db,
        scope="PLATFORM",
        organization_id=org.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role="PLATFORM_SUPER_ADMIN",
        action="SUPPORT_ACCESS_GRANTED",
        entity_type="SUPPORT_GRANT",
        entity_id=grant.id,
        reason=payload.reason,
        summary=f"Time-limited support grant ({payload.duration_minutes}m) for {org.name}",
    )
    db.commit()
    return {"grant_id": grant.id, "expires_at": grant.expires_at.isoformat()}


@router.get("/support-diagnostics/{org_id}")
def view_scoped_support_diagnostics(
    org_id: str,
    auth: AuthContext = Depends(require_platform_super_admin),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    grant = db.scalar(
        select(SupportAccessGrant).where(
            SupportAccessGrant.operator_user_id == auth.user.id,
            SupportAccessGrant.organization_id == org_id,
            SupportAccessGrant.revoked_at.is_(None),
        )
    )
    if not grant or (
        grant.expires_at.replace(tzinfo=timezone.utc)
        if grant.expires_at.tzinfo is None
        else grant.expires_at
    ) <= now:
        raise HTTPException(
            status_code=403,
            detail="Explicit, unexpired SupportAccessGrant required for tenant diagnostics",
        )
    shipment_count = db.scalar(
        select(func.count(Shipment.id)).where(Shipment.organization_id == org_id)
    ) or 0
    write_audit(
        db,
        scope="PLATFORM",
        organization_id=org_id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role="PLATFORM_SUPER_ADMIN",
        action="SUPPORT_DIAGNOSTICS_VIEWED",
        entity_type="SUPPORT_GRANT",
        entity_id=grant.id,
        summary=f"Viewed aggregate diagnostics under support grant {grant.id}",
    )
    db.commit()
    return {"organization_id": org_id, "shipment_count": shipment_count, "grant_id": grant.id}


@router.get("/audit-logs")
def platform_audit_logs(
    auth: AuthContext = Depends(require_platform_super_admin),
    db: Session = Depends(get_db),
):
    logs = db.scalars(
        select(AuditLog).where(AuditLog.scope == "PLATFORM").order_by(AuditLog.created_at.desc()).limit(200)
    ).all()
    return [
        {
            "id": l.id,
            "organization_id": l.organization_id,
            "actor_name": l.actor_name,
            "actor_role": l.actor_role,
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "result": l.result,
            "reason": l.reason,
            "summary": l.summary,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]
