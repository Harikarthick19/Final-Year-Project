from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database import get_db
from backend.app.models import (
    AuditLog,
    DevEmail,
    Invitation,
    Membership,
    User,
    UserSession,
)
from backend.app.rbac import (
    AuthContext,
    compute_effective_permissions,
    require_company_roles,
    write_audit,
)
from backend.app.security import generate_opaque_token, hash_secret_token, verify_password


router = APIRouter(prefix="/api/team", tags=["Company Team & Ownership"])


class InviteEmployeeRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    employee_id: str = Field(min_length=2, max_length=64)
    email: EmailStr
    mobile: str | None = None
    department: str = "Operations"
    designation: str = "Staff"
    role: str
    allowed_warehouse_ids: list[str] = Field(default_factory=list)
    can_invite_staff: bool = False


class MemberStatusRequest(BaseModel):
    status: str  # ACTIVE | SUSPENDED | DEACTIVATED
    reason: str = "Administrative update"


class UpdateMemberAccessRequest(BaseModel):
    role: str | None = None
    allowed_warehouse_ids: list[str] | None = None
    can_invite_staff: bool | None = None


class OwnershipTransferRequest(BaseModel):
    target_membership_id: str
    current_password: str = Field(min_length=6)


def _validate_invite_authority(auth: AuthContext, target_role: str, target_warehouses: list[str]) -> None:
    inviter_role = auth.membership.role if auth.membership else ""
    if target_role == "ORG_OWNER" and inviter_role != "ORG_OWNER":
        raise HTTPException(status_code=403, detail="Only an Organization Owner can invite another owner")
    if target_role == "PLATFORM_SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="Company users cannot create platform operators")
    if inviter_role == "COMPANY_ADMIN" and target_role == "ORG_OWNER":
        raise HTTPException(status_code=403, detail="Company Admin cannot create Organization Owners")
    if inviter_role == "OPERATIONS_MANAGER":
        if not auth.membership.can_invite_staff or target_role not in {"WAREHOUSE_MANAGER", "DISPATCHER"}:
            raise HTTPException(
                status_code=403,
                detail="Operations Manager can only invite warehouse managers or dispatchers when delegated",
            )
    if inviter_role == "WAREHOUSE_MANAGER":
        if not auth.membership.can_invite_staff or target_role != "DISPATCHER":
            raise HTTPException(
                status_code=403,
                detail="Warehouse Manager can only invite dispatchers when explicitly permitted",
            )
    if inviter_role in {"OPERATIONS_MANAGER", "WAREHOUSE_MANAGER"}:
        allowed = set(auth.membership.allowed_warehouse_ids or [])
        if not target_warehouses or not set(target_warehouses).issubset(allowed):
            raise HTTPException(
                status_code=403,
                detail="Invited staff warehouse scope must stay within your assigned warehouses",
            )


@router.get("/permissions-preview")
def preview_permissions(
    role: str,
    can_invite_staff: bool = False,
    warehouses: str = "",
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER"])
    ),
):
    wh_list = [w.strip() for w in warehouses.split(",") if w.strip()]
    return compute_effective_permissions(role, can_invite_staff, wh_list)


@router.get("/members")
def list_team_members(
    status_filter: str | None = None,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    org_id = auth.organization.id
    stmt = select(Membership).where(Membership.organization_id == org_id)
    if status_filter:
        stmt = stmt.where(Membership.status == status_filter.upper())
    members = db.scalars(stmt.order_by(Membership.created_at.desc())).all()

    inv_stmt = select(Invitation).where(Invitation.organization_id == org_id)
    if status_filter:
        inv_stmt = inv_stmt.where(Invitation.status == status_filter.upper())
    invites = db.scalars(inv_stmt.order_by(Invitation.created_at.desc())).all()

    return {
        "members": [
            {
                "id": m.id,
                "user_id": m.user_id,
                "full_name": (db.get(User, m.user_id).full_name if db.get(User, m.user_id) else ""),
                "email": m.official_email,
                "employee_id": m.employee_id,
                "mobile": m.mobile,
                "department": m.department,
                "designation": m.designation,
                "role": m.role,
                "allowed_warehouse_ids": m.allowed_warehouse_ids or [],
                "can_invite_staff": m.can_invite_staff,
                "status": m.status,
                "created_at": m.created_at.isoformat(),
            }
            for m in members
        ],
        "invitations": [
            {
                "id": i.id,
                "full_name": i.full_name,
                "email": i.email,
                "employee_id": i.employee_id,
                "role": i.role,
                "allowed_warehouse_ids": i.allowed_warehouse_ids or [],
                "status": i.status,
                "expires_at": i.expires_at.isoformat(),
                "created_at": i.created_at.isoformat(),
            }
            for i in invites
        ],
    }


@router.post("/invitations")
def invite_employee(
    payload: InviteEmployeeRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER"])
    ),
    db: Session = Depends(get_db),
):
    _validate_invite_authority(auth, payload.role, payload.allowed_warehouse_ids)
    org = auth.organization
    email_norm = payload.email.lower().strip()

    existing_user = db.scalar(select(User).where(User.email == email_norm))
    if existing_user:
        existing_mem = db.scalar(
            select(Membership).where(
                Membership.organization_id == org.id,
                Membership.user_id == existing_user.id,
                Membership.status == "ACTIVE",
            )
        )
        if existing_mem:
            raise HTTPException(
                status_code=409,
                detail="This employee already has an active membership in your company",
            )

    # Supersede any prior PENDING invitations for same email in this company
    prior = db.scalars(
        select(Invitation).where(
            Invitation.organization_id == org.id,
            Invitation.email == email_norm,
            Invitation.status == "PENDING",
        )
    ).all()
    for p in prior:
        p.status = "SUPERSEDED"

    raw_token = generate_opaque_token(24)
    settings = get_settings()
    inv = Invitation(
        organization_id=org.id,
        inviter_user_id=auth.user.id,
        email=email_norm,
        full_name=payload.full_name.strip(),
        employee_id=payload.employee_id.strip(),
        mobile=payload.mobile,
        department=payload.department,
        designation=payload.designation,
        role=payload.role,
        allowed_warehouse_ids=payload.allowed_warehouse_ids,
        can_invite_staff=payload.can_invite_staff,
        token_hash=hash_secret_token(raw_token),
        status="PENDING",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=settings.invite_ttl_hours),
    )
    db.add(inv)
    db.flush()

    action_url = f"/invite/{raw_token}"
    db.add(
        DevEmail(
            to_email=email_norm,
            subject=f"LogiCore Employee Invitation — {org.name}",
            body_text=(
                f"Hello {inv.full_name}, {auth.user.full_name} invited you to {org.name} "
                f"as {inv.role}. Activate your account and set a private password at {action_url}."
            ),
            action_url=action_url,
            meta_json={"organization_id": org.id, "invitation_id": inv.id, "role": inv.role},
        )
    )
    write_audit(
        db,
        scope="COMPANY",
        organization_id=org.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="EMPLOYEE_INVITED",
        entity_type="INVITATION",
        entity_id=inv.id,
        summary=f"Invited {email_norm} ({inv.role}) scoped to warehouses {inv.allowed_warehouse_ids}",
    )
    db.commit()
    return {
        "invitation_id": inv.id,
        "status": inv.status,
        "expires_at": inv.expires_at.isoformat(),
        "dev_action_url": action_url if settings.environment in {"development", "test"} else None,
    }


@router.post("/invitations/{invitation_id}/resend")
def resend_invitation(
    invitation_id: str,
    auth: AuthContext = Depends(require_company_roles(["ORG_OWNER", "COMPANY_ADMIN"])),
    db: Session = Depends(get_db),
):
    old_inv = db.get(Invitation, invitation_id)
    if not old_inv or old_inv.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Invitation not found")
    old_inv.status = "REVOKED"
    old_inv.revoked_at = datetime.now(timezone.utc)

    raw_token = generate_opaque_token(24)
    settings = get_settings()
    new_inv = Invitation(
        organization_id=old_inv.organization_id,
        inviter_user_id=auth.user.id,
        email=old_inv.email,
        full_name=old_inv.full_name,
        employee_id=old_inv.employee_id,
        mobile=old_inv.mobile,
        department=old_inv.department,
        designation=old_inv.designation,
        role=old_inv.role,
        allowed_warehouse_ids=old_inv.allowed_warehouse_ids,
        can_invite_staff=old_inv.can_invite_staff,
        token_hash=hash_secret_token(raw_token),
        status="PENDING",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=settings.invite_ttl_hours),
    )
    db.add(new_inv)
    action_url = f"/invite/{raw_token}"
    db.add(
        DevEmail(
            to_email=new_inv.email,
            subject=f"LogiCore Invitation Resent — {auth.organization.name}",
            body_text=f"Your earlier invitation was invalidated. Use {action_url}.",
            action_url=action_url,
            meta_json={"invitation_id": new_inv.id},
        )
    )
    db.commit()
    return {"invitation_id": new_inv.id, "dev_action_url": action_url}


@router.patch("/members/{membership_id}/status")
def update_member_status(
    membership_id: str,
    payload: MemberStatusRequest,
    auth: AuthContext = Depends(require_company_roles(["ORG_OWNER", "COMPANY_ADMIN"])),
    db: Session = Depends(get_db),
):
    target = db.get(Membership, membership_id)
    if not target or target.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Membership not found")
    if target.role == "ORG_OWNER" and auth.membership.role != "ORG_OWNER":
        raise HTTPException(status_code=403, detail="Company Admin cannot suspend or deactivate an Owner")

    if target.role == "ORG_OWNER" and payload.status in {"SUSPENDED", "DEACTIVATED"}:
        active_owners = db.scalars(
            select(Membership).where(
                Membership.organization_id == auth.organization.id,
                Membership.role == "ORG_OWNER",
                Membership.status == "ACTIVE",
            )
        ).all()
        if len(active_owners) <= 1:
            raise HTTPException(
                status_code=409,
                detail="Cannot suspend or remove the last active Organization Owner",
            )

    target.status = payload.status.upper()
    if target.status in {"SUSPENDED", "DEACTIVATED"}:
        sessions = db.scalars(
            select(UserSession).where(
                UserSession.user_id == target.user_id,
                UserSession.revoked_at.is_(None),
            )
        ).all()
        for ses in sessions:
            ses.revoked_at = datetime.now(timezone.utc)
            ses.revoked_reason = f"MEMBERSHIP_{target.status}"

    write_audit(
        db,
        scope="COMPANY",
        organization_id=auth.organization.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action=f"MEMBER_{target.status}",
        entity_type="MEMBERSHIP",
        entity_id=target.id,
        reason=payload.reason,
        summary=f"Set {target.official_email} membership to {target.status} and revoked active sessions",
    )
    db.commit()
    return {"ok": True, "status": target.status}


@router.patch("/members/{membership_id}/access")
def update_member_access(
    membership_id: str,
    payload: UpdateMemberAccessRequest,
    auth: AuthContext = Depends(require_company_roles(["ORG_OWNER", "COMPANY_ADMIN"])),
    db: Session = Depends(get_db),
):
    target = db.get(Membership, membership_id)
    if not target or target.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Membership not found")
    if target.user_id == auth.user.id and payload.role and payload.role != target.role:
        raise HTTPException(status_code=403, detail="Cannot elevate or alter your own role")
    if payload.role == "ORG_OWNER" and auth.membership.role != "ORG_OWNER":
        raise HTTPException(status_code=403, detail="Company Admin cannot promote to Owner")

    if payload.role is not None:
        target.role = payload.role
    if payload.allowed_warehouse_ids is not None:
        target.allowed_warehouse_ids = payload.allowed_warehouse_ids
    if payload.can_invite_staff is not None:
        target.can_invite_staff = payload.can_invite_staff

    write_audit(
        db,
        scope="COMPANY",
        organization_id=auth.organization.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="MEMBER_ACCESS_UPDATED",
        entity_type="MEMBERSHIP",
        entity_id=target.id,
        summary=f"Updated {target.official_email} role={target.role}, warehouses={target.allowed_warehouse_ids}",
    )
    db.commit()
    return {"ok": True, "role": target.role, "allowed_warehouse_ids": target.allowed_warehouse_ids}


@router.post("/transfer-ownership")
def transfer_ownership(
    payload: OwnershipTransferRequest,
    auth: AuthContext = Depends(require_company_roles(["ORG_OWNER"])),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, auth.user.password_hash):
        raise HTTPException(status_code=401, detail="Reauthentication failed: invalid password")

    target = db.get(Membership, payload.target_membership_id)
    if not target or target.organization_id != auth.organization.id or target.status != "ACTIVE":
        raise HTTPException(status_code=404, detail="Target active company member not found")

    target.role = "ORG_OWNER"
    target.can_invite_staff = True
    auth.membership.role = "COMPANY_ADMIN"

    write_audit(
        db,
        scope="COMPANY",
        organization_id=auth.organization.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role="ORG_OWNER",
        action="OWNERSHIP_TRANSFERRED",
        entity_type="ORGANIZATION",
        entity_id=auth.organization.id,
        summary=f"Ownership transferred from {auth.user.email} to {target.official_email}",
    )
    db.commit()
    return {"ok": True, "new_owner_membership_id": target.id}


@router.get("/audit-logs")
def company_audit_logs(
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    logs = db.scalars(
        select(AuditLog)
        .where(
            AuditLog.scope == "COMPANY",
            AuditLog.organization_id == auth.organization.id,
        )
        .order_by(AuditLog.created_at.desc())
        .limit(250)
    ).all()
    return [
        {
            "id": l.id,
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
