from __future__ import annotations

import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id(prefix: str = "") -> str:
    uid = uuid.uuid4().hex[:12]
    return f"{prefix}_{uid}" if prefix else uid


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("org"))
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    region: Mapped[str] = mapped_column(String(120), default="Tamil Nadu, India")
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kolkata")
    subscription_tier: Mapped[str] = mapped_column(String(40), default="ENTERPRISE")
    subscription_status: Mapped[str] = mapped_column(String(32), default="ACTIVE")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    offline_release_policy_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    suspended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("usr"))
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    mfa_secret: Mapped[str | None] = mapped_column(String(64), nullable=True)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    is_platform_super_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class UserSession(Base):
    __tablename__ = "user_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("ses"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    active_org_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    token_jti: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    mfa_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Membership(Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("organization_id", "user_id", name="uq_org_user_membership"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("mem"))
    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    employee_id: Mapped[str] = mapped_column(String(64), nullable=False)
    official_email: Mapped[str] = mapped_column(String(255), nullable=False)
    mobile: Mapped[str | None] = mapped_column(String(32), nullable=True)
    department: Mapped[str] = mapped_column(String(100), default="Operations")
    designation: Mapped[str] = mapped_column(String(120), default="Staff")
    role: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    allowed_warehouse_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    can_invite_staff: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(24), default="ACTIVE", index=True)
    invited_by_user_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Invitation(Base):
    __tablename__ = "invitations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("inv"))
    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    inviter_user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    employee_id: Mapped[str] = mapped_column(String(64), nullable=False)
    mobile: Mapped[str | None] = mapped_column(String(32), nullable=True)
    department: Mapped[str] = mapped_column(String(100), default="Operations")
    designation: Mapped[str] = mapped_column(String(120), default="Staff")
    role: Mapped[str] = mapped_column(String(48), nullable=False)
    allowed_warehouse_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    can_invite_staff: Mapped[bool] = mapped_column(Boolean, default=False)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), default="PENDING", index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DevEmail(Base):
    __tablename__ = "dev_emails"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("eml"))
    to_email: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    body_text: Mapped[str] = mapped_column(Text, nullable=False)
    action_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    meta_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SupportAccessGrant(Base):
    __tablename__ = "support_access_grants"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("sup"))
    operator_user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    reason: Mapped[str] = mapped_column(String(255), nullable=False)
    scope: Mapped[str] = mapped_column(String(120), default="READ_DIAGNOSTICS")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Warehouse(Base):
    __tablename__ = "warehouses"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("wh"))
    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    code: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    address: Mapped[str] = mapped_column(String(255), nullable=False)
    city: Mapped[str] = mapped_column(String(120), nullable=False)
    state: Mapped[str] = mapped_column(String(120), default="Tamil Nadu")
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    contact_name: Mapped[str] = mapped_column(String(120), default="Hub Supervisor")
    contact_phone: Mapped[str] = mapped_column(String(32), default="+91 44 4000 8100")
    operating_hours: Mapped[str] = mapped_column(String(64), default="06:00 - 22:00 IST")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_currently_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Driver(Base):
    __tablename__ = "drivers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("drv"))
    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), index=True)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    mobile: Mapped[str | None] = mapped_column(String(32), nullable=True)
    licence_number: Mapped[str] = mapped_column(String(64), nullable=False)
    licence_expiry: Mapped[str] = mapped_column(String(32), nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(32), default="English")
    preferred_channel: Mapped[str] = mapped_column(String(32), default="SMS_WEB")
    backup_channel: Mapped[str] = mapped_column(String(32), default="WAREHOUSE_QR")
    smartphone_available: Mapped[bool] = mapped_column(Boolean, default=True)
    tracking_source: Mapped[str] = mapped_column(String(32), default="BROWSER_GEOLOCATION")
    assigned_vehicle_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    current_shipment_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    emergency_contact: Mapped[str | None] = mapped_column(String(64), nullable=True)
    availability: Mapped[str] = mapped_column(String(32), default="AVAILABLE")
    verification_status: Mapped[str] = mapped_column(String(32), default="NOT_STARTED")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Vehicle(Base):
    __tablename__ = "vehicles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("veh"))
    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    warehouse_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    registration_number: Mapped[str] = mapped_column(String(32), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String(64), nullable=False)
    capacity_kg: Mapped[int] = mapped_column(Integer, default=2500)
    assigned_driver_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    current_shipment_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    availability: Mapped[str] = mapped_column(String(32), default="AVAILABLE")
    maintenance_status: Mapped[str] = mapped_column(String(32), default="OPERATIONAL")
    insurance_expiry: Mapped[str] = mapped_column(String(32), default="2027-06-30")
    registration_doc_status: Mapped[str] = mapped_column(String(32), default="VALID")
    gps_device_id: Mapped[str | None] = mapped_column(String(64), nullable=True)


class Shipment(Base):
    __tablename__ = "shipments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("shp"))
    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"), index=True)
    order_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    tracking_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    public_access_token: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    customer_name: Mapped[str] = mapped_column(String(200), nullable=False)
    customer_mobile_masked: Mapped[str] = mapped_column(String(32), nullable=False)
    customer_verify_last4: Mapped[str] = mapped_column(String(8), default="0000")
    pickup_city: Mapped[str] = mapped_column(String(120), nullable=False)
    pickup_address: Mapped[str] = mapped_column(String(255), nullable=False)
    pickup_lat: Mapped[float] = mapped_column(Float, nullable=False)
    pickup_lng: Mapped[float] = mapped_column(Float, nullable=False)
    delivery_city: Mapped[str] = mapped_column(String(120), nullable=False)
    delivery_address: Mapped[str] = mapped_column(String(255), nullable=False)
    delivery_lat: Mapped[float] = mapped_column(Float, nullable=False)
    delivery_lng: Mapped[float] = mapped_column(Float, nullable=False)
    parcel_category: Mapped[str] = mapped_column(String(64), default="Electronics")
    parcel_quantity: Mapped[int] = mapped_column(Integer, default=1)
    parcel_weight_kg: Mapped[float] = mapped_column(Float, default=10.0)
    priority: Mapped[str] = mapped_column(String(32), default="STANDARD")
    status: Mapped[str] = mapped_column(String(40), default="CREATED", index=True)
    tracking_health: Mapped[str] = mapped_column(String(32), default="HEALTHY")
    predicted_risk_band: Mapped[str] = mapped_column(String(24), default="LOW")
    scheduled_dispatch_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    original_deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revised_eta_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    assigned_driver_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    assigned_vehicle_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    active_assignment_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    route_progress: Mapped[float] = mapped_column(Float, default=0.0)
    last_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_speed_kmh: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_gps_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delay_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class DriverAssignment(Base):
    __tablename__ = "driver_assignments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("asg"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("drivers.id"), index=True)
    vehicle_id: Mapped[str] = mapped_column(ForeignKey("vehicles.id"), index=True)
    status: Mapped[str] = mapped_column(String(32), default="PENDING_VERIFICATION", index=True)
    driver_response: Mapped[str] = mapped_column(String(24), default="PENDING")
    channel_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    pickup_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    location_consent_granted: Mapped[bool] = mapped_column(Boolean, default=False)
    tracking_token: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    tracking_token_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    replaces_assignment_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reassignment_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    assigned_by_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class VerificationChallenge(Base):
    __tablename__ = "verification_challenges"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("chk"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    assignment_id: Mapped[str] = mapped_column(ForeignKey("driver_assignments.id", ondelete="CASCADE"), index=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("drivers.id"), index=True)
    channel: Mapped[str] = mapped_column(String(32), default="SMS_WEB")
    language: Mapped[str] = mapped_column(String(32), default="English")
    otp_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    qr_nonce_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="PENDING", index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, default=5)
    resend_count: Mapped[int] = mapped_column(Integer, default=0)
    last_sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verified_method: Mapped[str | None] = mapped_column(String(64), nullable=True)


class ExceptionApproval(Base):
    __tablename__ = "exception_approvals"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("exc"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    assignment_id: Mapped[str] = mapped_column(ForeignKey("driver_assignments.id", ondelete="CASCADE"), index=True)
    requested_by_user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), nullable=False)
    approved_by_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    reason: Mapped[str] = mapped_column(String(255), nullable=False)
    driver_acknowledgement: Mapped[str] = mapped_column(String(255), nullable=False)
    offline_captured: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(24), default="PENDING")  # PENDING | APPROVED | REJECTED
    decision_notes: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ProviderCallbackLog(Base):
    __tablename__ = "provider_callback_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("cbk"))
    provider: Mapped[str] = mapped_column(String(48), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    channel: Mapped[str] = mapped_column(String(32), nullable=False)
    payload_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ConsentEvent(Base):
    __tablename__ = "consent_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("con"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    assignment_id: Mapped[str] = mapped_column(ForeignKey("driver_assignments.id", ondelete="CASCADE"), index=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("drivers.id"), index=True)
    action: Mapped[str] = mapped_column(String(32), nullable=False)  # GRANTED | DENIED | WITHDRAWN | ENDED
    source: Mapped[str] = mapped_column(String(48), default="BROWSER_GEOLOCATION")
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class GpsObservation(Base):
    __tablename__ = "gps_observations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("gps"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    assignment_id: Mapped[str] = mapped_column(ForeignKey("driver_assignments.id"), index=True)
    event_timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lng: Mapped[float] = mapped_column(Float, nullable=False)
    accuracy_meters: Mapped[float] = mapped_column(Float, default=15.0)
    speed_kmh: Mapped[float | None] = mapped_column(Float, nullable=True)
    heading_deg: Mapped[float | None] = mapped_column(Float, nullable=True)
    source: Mapped[str] = mapped_column(String(32), default="BROWSER_GEOLOCATION")
    is_manual_checkpoint: Mapped[bool] = mapped_column(Boolean, default=False)
    accepted: Mapped[bool] = mapped_column(Boolean, default=True)
    rejection_reason: Mapped[str | None] = mapped_column(String(120), nullable=True)


class ShipmentEvent(Base):
    __tablename__ = "shipment_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("evt"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    event_type: Mapped[str] = mapped_column(String(48), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    actor: Mapped[str] = mapped_column(String(120), nullable=False)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class NotificationRecord(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("ntf"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    channel: Mapped[str] = mapped_column(String(32), default="SMS")
    language: Mapped[str] = mapped_column(String(32), default="English")
    recipient_masked: Mapped[str] = mapped_column(String(64), nullable=False)
    message_en: Mapped[str] = mapped_column(Text, nullable=False)
    message_ta: Mapped[str | None] = mapped_column(Text, nullable=True)
    approved_by_user_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_simulation: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class PredictionRecord(Base):
    __tablename__ = "prediction_records"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("prd"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id"), index=True)
    shipment_id: Mapped[str] = mapped_column(ForeignKey("shipments.id", ondelete="CASCADE"), index=True)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False)
    source: Mapped[str] = mapped_column(String(48), nullable=False)
    checkpoint_progress: Mapped[float] = mapped_column(Float, default=0.0)
    predicted_eta_minutes: Mapped[float] = mapped_column(Float, nullable=False)
    baseline_eta_minutes: Mapped[float] = mapped_column(Float, nullable=False)
    delay_risk_band: Mapped[str] = mapped_column(String(24), nullable=False)
    delay_probability: Mapped[float | None] = mapped_column(Float, nullable=True)
    tracking_health: Mapped[str] = mapped_column(String(32), nullable=False)
    anomaly_label: Mapped[str] = mapped_column(String(48), default="NORMAL_MOVEMENT")
    data_quality_flags: Mapped[list[str]] = mapped_column(JSON, default=list)
    fallback_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    explanation_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("aud"))
    scope: Mapped[str] = mapped_column(String(24), default="COMPANY", index=True)  # PLATFORM | COMPANY
    organization_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_name: Mapped[str] = mapped_column(String(200), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(48), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(48), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False)
    result: Mapped[str] = mapped_column(String(24), default="SUCCESS")
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ---------------------------------------------------------------------------
# LogiCore Voice Connect — Two-Device Pairing, Push & Real-Time Call State
# ---------------------------------------------------------------------------


class DriverPairingToken(Base):
    __tablename__ = "driver_pairing_tokens"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("pair"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("drivers.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    short_code_hash: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    preferred_language: Mapped[str] = mapped_column(String(32), default="English")
    vehicle_reg: Mapped[str | None] = mapped_column(String(48), nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="PENDING", index=True)  # PENDING | USED | EXPIRED | REVOKED
    created_by_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DriverDevice(Base):
    __tablename__ = "driver_devices"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("dev"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("drivers.id", ondelete="CASCADE"), index=True)
    session_token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    device_label: Mapped[str] = mapped_column(String(160), default="Mobile Browser")
    preferred_language: Mapped[str] = mapped_column(String(32), default="English")
    status: Mapped[str] = mapped_column(String(24), default="CONNECTED", index=True)  # CONNECTED | RECONNECTING | OFFLINE | REVOKED
    sound_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    notifications_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    gps_permission: Mapped[str] = mapped_column(String(24), default="UNKNOWN")  # UNKNOWN | GRANTED | DENIED
    speech_voices_count: Mapped[int] = mapped_column(Integer, default=0)
    available_languages_json: Mapped[list[str]] = mapped_column(JSON, default=list)
    last_heartbeat_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    connected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    disconnected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    session_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class PushSubscriptionRecord(Base):
    __tablename__ = "push_subscriptions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("psh"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("drivers.id", ondelete="CASCADE"), index=True)
    device_id: Mapped[str] = mapped_column(ForeignKey("driver_devices.id", ondelete="CASCADE"), index=True)
    endpoint: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    p256dh: Mapped[str] = mapped_column(String(255), nullable=False)
    auth: Mapped[str] = mapped_column(String(128), nullable=False)
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_pushed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class VoiceCallSession(Base):
    __tablename__ = "voice_call_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("call"))
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    shipment_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    assignment_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("drivers.id", ondelete="CASCADE"), index=True)
    device_id: Mapped[str] = mapped_column(ForeignKey("driver_devices.id", ondelete="CASCADE"), index=True)
    shipment_tracking_id: Mapped[str] = mapped_column(String(64), nullable=False)
    driver_name: Mapped[str] = mapped_column(String(200), nullable=False)
    driver_mobile_masked: Mapped[str] = mapped_column(String(48), nullable=False)
    vehicle_reg: Mapped[str] = mapped_column(String(48), nullable=False)
    pickup_city: Mapped[str] = mapped_column(String(120), nullable=False)
    pickup_warehouse: Mapped[str] = mapped_column(String(200), nullable=False)
    delivery_city: Mapped[str] = mapped_column(String(120), nullable=False)
    language: Mapped[str] = mapped_column(String(32), default="English")
    is_test_call: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(36), default="INITIALISING", index=True)
    pickup_code_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    pickup_code_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_attempts: Mapped[int] = mapped_column(Integer, default=0)
    pickup_max_attempts: Mapped[int] = mapped_column(Integer, default=5)
    pickup_last_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    initiated_by_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    initiated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    ringing_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    failure_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)


class VoiceCallEvent(Base):
    __tablename__ = "voice_call_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: new_id("vevt"))
    call_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    organization_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    shipment_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    driver_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    device_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    assignment_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    payload_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
