from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.models import (
    AuditLog,
    Membership,
    Organization,
    SupportAccessGrant,
    User,
    UserSession,
)
from backend.app.security import decode_access_jwt


ROLE_HIERARCHY = {
    "ORG_OWNER": 6,
    "COMPANY_ADMIN": 5,
    "OPERATIONS_MANAGER": 4,
    "WAREHOUSE_MANAGER": 3,
    "DISPATCHER": 2,
    "AUDITOR": 1,
}

# Permissions matrix previewed during Add Employee & enforced on backend routes
ROLE_DEFAULT_PERMISSIONS: dict[str, list[str]] = {
    "ORG_OWNER": [
        "company.manage",
        "company.ownership.transfer",
        "team.invite.any",
        "team.suspend",
        "warehouses.manage",
        "fleet.manage",
        "shipments.read",
        "shipments.write",
        "exceptions.approve",
        "ai.read",
        "ai.simulate",
        "audit.read",
    ],
    "COMPANY_ADMIN": [
        "team.invite.non_owner",
        "team.suspend",
        "warehouses.manage",
        "fleet.manage",
        "shipments.read",
        "shipments.write",
        "exceptions.approve",
        "ai.read",
        "audit.read",
    ],
    "OPERATIONS_MANAGER": [
        "shipments.read",
        "shipments.write",
        "drivers.register",
        "exceptions.approve",
        "handovers.manage",
        "reports.export",
        "ai.read",
        "ai.simulate",
    ],
    "WAREHOUSE_MANAGER": [
        "shipments.read",
        "shipments.write",
        "drivers.register",
        "handoff.confirm",
        "exceptions.approve",
    ],
    "DISPATCHER": [
        "shipments.read",
        "shipments.write",
        "drivers.register",
        "challenges.issue",
        "lifecycle.operate",
    ],
    "AUDITOR": [
        "shipments.read",
        "reports.read",
        "audit.read",
        "ai.read",
    ],
}


def compute_effective_permissions(
    role: str,
    can_invite_staff: bool = False,
    allowed_warehouses: list[str] | None = None,
) -> dict:
    perms = list(ROLE_DEFAULT_PERMISSIONS.get(role, []))
    if can_invite_staff and role in {"OPERATIONS_MANAGER", "WAREHOUSE_MANAGER"}:
        perms.append("team.invite.delegated_local")
    return {
        "role": role,
        "permissions": sorted(set(perms)),
        "warehouse_scope": "ALL_COMPANY_WAREHOUSES"
        if role in {"ORG_OWNER", "COMPANY_ADMIN"} or not allowed_warehouses
        else allowed_warehouses,
    }


def write_audit(
    db: Session,
    *,
    scope: str,
    actor_id: str,
    actor_name: str,
    actor_role: str,
    action: str,
    entity_type: str,
    entity_id: str,
    summary: str,
    organization_id: str | None = None,
    result: str = "SUCCESS",
    reason: str | None = None,
) -> AuditLog:
    entry = AuditLog(
        scope=scope,
        organization_id=organization_id,
        actor_id=actor_id,
        actor_name=actor_name,
        actor_role=actor_role,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        result=result,
        reason=reason,
        summary=summary,
    )
    db.add(entry)
    return entry


@dataclass
class AuthContext:
    user: User
    session: UserSession
    membership: Membership | None
    organization: Organization | None
    support_grant: SupportAccessGrant | None = None

    @property
    def is_platform_operator(self) -> bool:
        return bool(self.user.is_platform_super_admin)

    @property
    def effective_role(self) -> str:
        if self.user.is_platform_super_admin and not self.membership:
            return "PLATFORM_SUPER_ADMIN"
        return self.membership.role if self.membership else "NONE"

    def ensure_warehouse_access(self, warehouse_id: str) -> None:
        if self.membership is None:
            raise HTTPException(status_code=403, detail="No active company membership")
        if self.membership.role in {"ORG_OWNER", "COMPANY_ADMIN"}:
            return
        allowed = self.membership.allowed_warehouse_ids or []
        if warehouse_id not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: warehouse outside assigned scope",
            )

    def allowed_warehouses(self) -> list[str] | None:
        """Returns None when unrestricted across the company, else list of allowed warehouse IDs."""
        if not self.membership:
            return []
        if self.membership.role in {"ORG_OWNER", "COMPANY_ADMIN"}:
            return None
        return list(self.membership.allowed_warehouse_ids or [])


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def get_current_auth(
    authorization: str | None = Header(default=None),
    x_organization_id: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthContext:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    raw_token = authorization.split(" ", 1)[1].strip()
    try:
        claims = decode_access_jwt(raw_token)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        ) from exc

    user_id = claims.get("sub")
    session_id = claims.get("sid")
    jti = claims.get("jti")
    now = datetime.now(timezone.utc)

    session = db.scalar(
        select(UserSession).where(
            UserSession.id == session_id,
            UserSession.user_id == user_id,
            UserSession.token_jti == jti,
        )
    )
    if (
        not session
        or session.revoked_at is not None
        or _as_utc(session.expires_at) <= now
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or revoked",
        )

    user = db.get(User, user_id)
    if not user or not user.active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account inactive",
        )

    if not session.mfa_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="MFA verification required before accessing workspace",
        )

    target_org_id = x_organization_id or session.active_org_id
    membership: Membership | None = None
    organization: Organization | None = None
    support_grant: SupportAccessGrant | None = None

    if target_org_id:
        organization = db.get(Organization, target_org_id)
        if not organization or not organization.active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Organization suspended or unavailable",
            )
        membership = db.scalar(
            select(Membership).where(
                Membership.organization_id == target_org_id,
                Membership.user_id == user.id,
            )
        )
        if membership:
            if membership.status != "ACTIVE":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Membership is {membership.status.lower()}",
                )
        elif user.is_platform_super_admin:
            # Support access requires an explicit, unexpired, unrevoked SupportAccessGrant
            grant = db.scalar(
                select(SupportAccessGrant).where(
                    SupportAccessGrant.operator_user_id == user.id,
                    SupportAccessGrant.organization_id == target_org_id,
                    SupportAccessGrant.revoked_at.is_(None),
                )
            )
            if grant and _as_utc(grant.expires_at) > now:
                support_grant = grant
            else:
                support_grant = None

    return AuthContext(
        user=user,
        session=session,
        membership=membership,
        organization=organization,
        support_grant=support_grant,
    )


def require_platform_super_admin(
    auth: AuthContext = Depends(get_current_auth),
) -> AuthContext:
    if not auth.user.is_platform_super_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform Super Admin privileges required",
        )
    return auth


def require_company_roles(allowed_roles: Iterable[str]):
    allowed_set = set(allowed_roles)

    def _dependency(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if not auth.membership or not auth.organization:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Active company membership required (platform operators have no routine tenant data access)",
            )
        if auth.membership.role not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role {auth.membership.role} is not permitted for this operation",
            )
        return auth

    return _dependency
