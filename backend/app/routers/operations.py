from __future__ import annotations

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.database import get_db
from backend.app.models import (
    Driver,
    DriverAssignment,
    Shipment,
    ShipmentEvent,
    Vehicle,
    Warehouse,
)
from backend.app.rbac import AuthContext, require_company_roles, write_audit
from backend.app.security import generate_opaque_token


router = APIRouter(prefix="/api", tags=["Warehouses, Fleet & Shipments"])


class CreateWarehouseRequest(BaseModel):
    code: str
    name: str
    address: str
    city: str
    state: str = "Tamil Nadu"
    lat: float
    lng: float
    is_currently_active: bool = True


class RegisterDriverRequest(BaseModel):
    warehouse_id: str
    full_name: str = Field(min_length=2)
    mobile: str | None = None
    licence_number: str
    licence_expiry: str
    preferred_language: str = "English"
    preferred_channel: str = "SMS_WEB"
    backup_channel: str = "WAREHOUSE_QR"
    smartphone_available: bool = True
    tracking_source: str = "BROWSER_GEOLOCATION"
    assigned_vehicle_id: str | None = None
    emergency_contact: str | None = None


class UpdateDriverPreferencesRequest(BaseModel):
    preferred_language: str | None = None
    preferred_channel: str | None = None
    backup_channel: str | None = None
    smartphone_available: bool | None = None
    tracking_source: str | None = None


class CreateVehicleRequest(BaseModel):
    warehouse_id: str | None = None
    registration_number: str
    vehicle_type: str
    capacity_kg: int = 2500
    gps_device_id: str | None = None


class CreateShipmentRequest(BaseModel):
    order_id: str
    warehouse_id: str
    customer_name: str
    customer_mobile_masked: str = "+91 98XXX XX410"
    customer_verify_last4: str = "0410"
    pickup_city: str
    pickup_address: str
    pickup_lat: float
    pickup_lng: float
    delivery_city: str
    delivery_address: str
    delivery_lat: float
    delivery_lng: float
    parcel_category: str = "Electronics"
    parcel_quantity: int = 1
    parcel_weight_kg: float = 10.0
    priority: str = "STANDARD"
    scheduled_dispatch_at: datetime | None = None
    original_deadline_at: datetime | None = None
    assigned_driver_id: str | None = None
    assigned_vehicle_id: str | None = None


class AssignShipmentRequest(BaseModel):
    driver_id: str
    vehicle_id: str


class ReassignDriverRequest(BaseModel):
    new_driver_id: str
    reason: str = Field(min_length=3)
    vehicle_id: str | None = None


@router.get("/warehouses")
def list_warehouses(
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    stmt = select(Warehouse).where(Warehouse.organization_id == auth.organization.id)
    allowed = auth.allowed_warehouses()
    if allowed is not None:
        if not allowed:
            return []
        stmt = stmt.where(Warehouse.id.in_(allowed))
    rows = db.scalars(stmt).all()
    return [
        {
            "id": w.id,
            "code": w.code,
            "name": w.name,
            "city": w.city,
            "lat": w.lat,
            "lng": w.lng,
            "active": w.active,
            "is_currently_active": w.is_currently_active,
        }
        for w in rows
    ]


@router.post("/warehouses")
def create_warehouse(
    payload: CreateWarehouseRequest,
    auth: AuthContext = Depends(require_company_roles(["ORG_OWNER", "COMPANY_ADMIN"])),
    db: Session = Depends(get_db),
):
    wh = Warehouse(
        organization_id=auth.organization.id,
        code=payload.code.upper().strip(),
        name=payload.name.strip(),
        address=payload.address,
        city=payload.city,
        state=payload.state,
        lat=payload.lat,
        lng=payload.lng,
        active=True,
        is_currently_active=payload.is_currently_active,
    )
    db.add(wh)
    db.commit()
    return {"id": wh.id, "code": wh.code, "city": wh.city}


@router.get("/drivers")
def list_drivers(
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    stmt = select(Driver).where(Driver.organization_id == auth.organization.id)
    allowed = auth.allowed_warehouses()
    if allowed is not None:
        if not allowed:
            return []
        stmt = stmt.where(Driver.warehouse_id.in_(allowed))
    rows = db.scalars(stmt).all()
    return [
        {
            "id": d.id,
            "warehouse_id": d.warehouse_id,
            "full_name": d.full_name,
            "mobile": d.mobile,
            "licence_number": d.licence_number,
            "preferred_language": d.preferred_language,
            "preferred_channel": d.preferred_channel,
            "backup_channel": d.backup_channel,
            "smartphone_available": d.smartphone_available,
            "tracking_source": d.tracking_source,
            "availability": d.availability,
            "verification_status": d.verification_status,
            "assigned_vehicle_id": d.assigned_vehicle_id,
            "current_shipment_id": d.current_shipment_id,
        }
        for d in rows
    ]


@router.post("/drivers")
def register_driver(
    payload: RegisterDriverRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    wh = db.get(Warehouse, payload.warehouse_id)
    if not wh or wh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Warehouse not found in company")
    auth.ensure_warehouse_access(wh.id)

    drv = Driver(
        organization_id=auth.organization.id,
        warehouse_id=wh.id,
        full_name=payload.full_name.strip(),
        mobile=payload.mobile,
        licence_number=payload.licence_number,
        licence_expiry=payload.licence_expiry,
        preferred_language=payload.preferred_language,
        preferred_channel=payload.preferred_channel,
        backup_channel=payload.backup_channel,
        smartphone_available=payload.smartphone_available,
        tracking_source=payload.tracking_source,
        assigned_vehicle_id=payload.assigned_vehicle_id,
        emergency_contact=payload.emergency_contact,
    )
    db.add(drv)
    db.flush()
    write_audit(
        db,
        scope="COMPANY",
        organization_id=auth.organization.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="DRIVER_REGISTERED",
        entity_type="DRIVER",
        entity_id=drv.id,
        summary=f"Registered driver {drv.full_name} (no employee login created) at warehouse {wh.code}",
    )
    db.commit()
    return {"id": drv.id, "full_name": drv.full_name, "preferred_language": drv.preferred_language}


@router.patch("/drivers/{driver_id}/preferences")
def update_driver_preferences(
    driver_id: str,
    payload: UpdateDriverPreferencesRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    drv = db.get(Driver, driver_id)
    if not drv or drv.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Driver not found")
    auth.ensure_warehouse_access(drv.warehouse_id)

    if payload.preferred_language is not None:
        drv.preferred_language = payload.preferred_language
    if payload.preferred_channel is not None:
        drv.preferred_channel = payload.preferred_channel
    if payload.backup_channel is not None:
        drv.backup_channel = payload.backup_channel
    if payload.smartphone_available is not None:
        drv.smartphone_available = payload.smartphone_available
    if payload.tracking_source is not None:
        drv.tracking_source = payload.tracking_source

    db.commit()
    return {
        "id": drv.id,
        "preferred_language": drv.preferred_language,
        "preferred_channel": drv.preferred_channel,
        "backup_channel": drv.backup_channel,
        "tracking_source": drv.tracking_source,
    }


@router.get("/vehicles")
def list_vehicles(
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER", "AUDITOR"])
    ),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(Vehicle).where(Vehicle.organization_id == auth.organization.id)
    ).all()
    return [
        {
            "id": v.id,
            "warehouse_id": v.warehouse_id,
            "registration_number": v.registration_number,
            "vehicle_type": v.vehicle_type,
            "capacity_kg": v.capacity_kg,
            "availability": v.availability,
            "gps_device_id": v.gps_device_id,
        }
        for v in rows
    ]


@router.post("/vehicles")
def create_vehicle(
    payload: CreateVehicleRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER"])
    ),
    db: Session = Depends(get_db),
):
    veh = Vehicle(
        organization_id=auth.organization.id,
        warehouse_id=payload.warehouse_id,
        registration_number=payload.registration_number.upper().strip(),
        vehicle_type=payload.vehicle_type,
        capacity_kg=payload.capacity_kg,
        gps_device_id=payload.gps_device_id,
    )
    db.add(veh)
    db.commit()
    return {"id": veh.id, "registration_number": veh.registration_number}


@router.get("/shipments")
def list_shipments(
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
    rows = db.scalars(stmt.order_by(Shipment.created_at.desc())).all()
    return [_serialize_shipment(s) for s in rows]


@router.get("/shipments/{shipment_id}")
def get_shipment(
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
    return _serialize_shipment(sh)


@router.post("/shipments")
def create_shipment(
    payload: CreateShipmentRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    wh = db.get(Warehouse, payload.warehouse_id)
    if not wh or wh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Warehouse not found")
    auth.ensure_warehouse_access(wh.id)

    now = datetime.now(timezone.utc)
    scheduled_dispatch = payload.scheduled_dispatch_at or now
    original_deadline = payload.original_deadline_at or (now + timedelta(hours=6))
    tracking_id = f"SHP-2026-{generate_opaque_token(3).upper()[:6]}"
    public_token = generate_opaque_token(18)

    sh = Shipment(
        organization_id=auth.organization.id,
        warehouse_id=wh.id,
        order_id=payload.order_id,
        tracking_id=tracking_id,
        public_access_token=public_token,
        customer_name=payload.customer_name,
        customer_mobile_masked=payload.customer_mobile_masked,
        customer_verify_last4=payload.customer_verify_last4,
        pickup_city=payload.pickup_city,
        pickup_address=payload.pickup_address,
        pickup_lat=payload.pickup_lat,
        pickup_lng=payload.pickup_lng,
        delivery_city=payload.delivery_city,
        delivery_address=payload.delivery_address,
        delivery_lat=payload.delivery_lat,
        delivery_lng=payload.delivery_lng,
        parcel_category=payload.parcel_category,
        parcel_quantity=payload.parcel_quantity,
        parcel_weight_kg=payload.parcel_weight_kg,
        priority=payload.priority,
        status="AWAITING_ASSIGNMENT",
        scheduled_dispatch_at=scheduled_dispatch,
        original_deadline_at=original_deadline,
        last_lat=payload.pickup_lat,
        last_lng=payload.pickup_lng,
    )
    db.add(sh)
    db.flush()

    assignment_payload = None
    if payload.assigned_driver_id and payload.assigned_vehicle_id:
        assignment = _assign_driver_to_shipment(
            db, auth, sh, payload.assigned_driver_id, payload.assigned_vehicle_id
        )
        assignment_payload = {
            "assignment_id": assignment.id,
            "tracking_token": assignment.tracking_token,
        }

    db.add(
        ShipmentEvent(
            organization_id=auth.organization.id,
            shipment_id=sh.id,
            event_type="SHIPMENT_CREATED",
            title="Shipment Registered",
            description=f"Registered at {wh.name} ({wh.city} -> {sh.delivery_city})",
            actor=auth.user.full_name,
        )
    )
    write_audit(
        db,
        scope="COMPANY",
        organization_id=auth.organization.id,
        actor_id=auth.user.id,
        actor_name=auth.user.full_name,
        actor_role=auth.membership.role,
        action="SHIPMENT_CREATED",
        entity_type="SHIPMENT",
        entity_id=sh.id,
        summary=f"Created shipment {sh.tracking_id} at warehouse {wh.code}",
    )
    db.commit()
    return {**_serialize_shipment(sh), "assignment": assignment_payload}


@router.post("/shipments/{shipment_id}/assign")
def assign_shipment(
    shipment_id: str,
    payload: AssignShipmentRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    sh = db.get(Shipment, shipment_id)
    if not sh or sh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Shipment not found")
    auth.ensure_warehouse_access(sh.warehouse_id)

    asg = _assign_driver_to_shipment(db, auth, sh, payload.driver_id, payload.vehicle_id)
    db.commit()
    return {"assignment_id": asg.id, "tracking_token": asg.tracking_token, "status": sh.status}


@router.post("/shipments/{shipment_id}/reassign")
def reassign_driver(
    shipment_id: str,
    payload: ReassignDriverRequest,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    sh = db.get(Shipment, shipment_id)
    if not sh or sh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Shipment not found")
    auth.ensure_warehouse_access(sh.warehouse_id)
    if sh.status in {"DELIVERED", "CANCELLED"}:
        raise HTTPException(status_code=400, detail="Cannot reassign a terminal shipment")

    new_drv = db.get(Driver, payload.new_driver_id)
    if not new_drv or new_drv.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Replacement driver not found")

    vehicle_id = payload.vehicle_id or sh.assigned_vehicle_id
    if not vehicle_id:
        raise HTTPException(status_code=400, detail="Vehicle required for handover")

    old_asg = db.get(DriverAssignment, sh.active_assignment_id) if sh.active_assignment_id else None
    if old_asg and old_asg.status == "ACTIVE":
        old_asg.status = "PENDING_HANDOVER"

    new_asg = DriverAssignment(
        organization_id=sh.organization_id,
        shipment_id=sh.id,
        driver_id=new_drv.id,
        vehicle_id=vehicle_id,
        status="PENDING_HANDOVER",
        tracking_token=generate_opaque_token(24),
        tracking_token_expires_at=datetime.now(timezone.utc) + timedelta(hours=12),
        replaces_assignment_id=old_asg.id if old_asg else None,
        reassignment_reason=payload.reason,
        assigned_by_user_id=auth.user.id,
    )
    db.add(new_asg)
    db.flush()

    sh.status = "DRIVER_REPLACEMENT_PENDING"
    db.add(
        ShipmentEvent(
            organization_id=sh.organization_id,
            shipment_id=sh.id,
            event_type="DRIVER_REASSIGNED",
            title="Driver Handover Initiated",
            description=f"Replacement driver {new_drv.full_name} assigned ({payload.reason}). Tracking ID {sh.tracking_id} preserved.",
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
        action="DRIVER_REASSIGNMENT_INITIATED",
        entity_type="SHIPMENT",
        entity_id=sh.id,
        reason=payload.reason,
        summary=f"Handover initiated on {sh.tracking_id} to {new_drv.full_name}; awaiting verification",
    )
    db.commit()
    return {
        "shipment_id": sh.id,
        "tracking_id": sh.tracking_id,
        "vehicle_id": vehicle_id,
        "handover_assignment_id": new_asg.id,
        "tracking_token": new_asg.tracking_token,
        "status": sh.status,
    }


@router.post("/shipments/{shipment_id}/deliver")
def mark_delivered(
    shipment_id: str,
    auth: AuthContext = Depends(
        require_company_roles(["ORG_OWNER", "COMPANY_ADMIN", "OPERATIONS_MANAGER", "WAREHOUSE_MANAGER", "DISPATCHER"])
    ),
    db: Session = Depends(get_db),
):
    sh = db.get(Shipment, shipment_id)
    if not sh or sh.organization_id != auth.organization.id:
        raise HTTPException(status_code=404, detail="Shipment not found")
    auth.ensure_warehouse_access(sh.warehouse_id)

    now = datetime.now(timezone.utc)
    sh.status = "DELIVERED"
    sh.delivered_at = now
    sh.route_progress = 1.0
    if sh.active_assignment_id:
        asg = db.get(DriverAssignment, sh.active_assignment_id)
        if asg:
            asg.status = "COMPLETED"
            asg.ended_at = now
            asg.location_consent_granted = False
    if sh.assigned_driver_id:
        drv = db.get(Driver, sh.assigned_driver_id)
        if drv:
            drv.availability = "AVAILABLE"
            drv.current_shipment_id = None
    if sh.assigned_vehicle_id:
        veh = db.get(Vehicle, sh.assigned_vehicle_id)
        if veh:
            veh.availability = "AVAILABLE"
            veh.current_shipment_id = None

    db.add(
        ShipmentEvent(
            organization_id=sh.organization_id,
            shipment_id=sh.id,
            event_type="DELIVERED",
            title="Delivered",
            description="Parcel delivered; driver and vehicle released; phone tracking ended.",
            actor=auth.user.full_name,
        )
    )
    db.commit()
    return {"ok": True, "status": sh.status, "delivered_at": now.isoformat()}


def _assign_driver_to_shipment(
    db: Session,
    auth: AuthContext,
    sh: Shipment,
    driver_id: str,
    vehicle_id: str,
) -> DriverAssignment:
    drv = db.get(Driver, driver_id)
    veh = db.get(Vehicle, vehicle_id)
    if not drv or drv.organization_id != sh.organization_id:
        raise HTTPException(status_code=404, detail="Driver not found in company")
    if not veh or veh.organization_id != sh.organization_id:
        raise HTTPException(status_code=404, detail="Vehicle not found in company")

    asg = DriverAssignment(
        organization_id=sh.organization_id,
        shipment_id=sh.id,
        driver_id=drv.id,
        vehicle_id=veh.id,
        status="PENDING_VERIFICATION",
        tracking_token=generate_opaque_token(24),
        tracking_token_expires_at=datetime.now(timezone.utc) + timedelta(hours=12),
        assigned_by_user_id=auth.user.id,
    )
    db.add(asg)
    db.flush()

    sh.assigned_driver_id = drv.id
    sh.assigned_vehicle_id = veh.id
    sh.active_assignment_id = asg.id
    sh.status = "DRIVER_ASSIGNED"
    drv.availability = "VERIFICATION_PENDING"
    drv.current_shipment_id = sh.id
    veh.availability = "IN_USE"
    veh.current_shipment_id = sh.id
    return asg


def _serialize_shipment(s: Shipment) -> dict:
    return {
        "id": s.id,
        "organization_id": s.organization_id,
        "warehouse_id": s.warehouse_id,
        "order_id": s.order_id,
        "tracking_id": s.tracking_id,
        "public_access_token": s.public_access_token,
        "customer_name": s.customer_name,
        "pickup_city": s.pickup_city,
        "delivery_city": s.delivery_city,
        "priority": s.priority,
        "status": s.status,
        "tracking_health": s.tracking_health,
        "predicted_risk_band": s.predicted_risk_band,
        "scheduled_dispatch_at": s.scheduled_dispatch_at.isoformat(),
        "original_deadline_at": s.original_deadline_at.isoformat(),
        "revised_eta_at": s.revised_eta_at.isoformat() if s.revised_eta_at else None,
        "delivered_at": s.delivered_at.isoformat() if s.delivered_at else None,
        "assigned_driver_id": s.assigned_driver_id,
        "assigned_vehicle_id": s.assigned_vehicle_id,
        "active_assignment_id": s.active_assignment_id,
        "route_progress": s.route_progress,
        "delay_reason": s.delay_reason,
    }
