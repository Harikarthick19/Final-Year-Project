from __future__ import annotations

import argparse
import getpass
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from backend.app.database import SessionLocal, init_db
from backend.app.models import (
    Driver,
    DriverAssignment,
    Membership,
    Organization,
    Shipment,
    ShipmentEvent,
    User,
    Vehicle,
    Warehouse,
)
from backend.app.rbac import write_audit
from backend.app.security import generate_mfa_secret, generate_opaque_token, hash_password


TAMIL_NADU_HUBS = [
    ("MAA", "Chennai Ambattur Logistics Hub", "Chennai", 13.1143, 80.1548, True),
    ("CJB", "Coimbatore Peelamedu Freight Depot", "Coimbatore", 11.0283, 77.0266, True),
    ("TRZ", "Tiruchirappalli Central Distribution", "Tiruchirappalli", 10.7905, 78.7047, True),
    ("IXM", "Madurai Kappalur Industrial Park", "Madurai", 9.8396, 78.0273, False),
    ("SXV", "Salem Omalur Regional Terminal", "Salem", 11.7418, 78.0448, False),
    ("HSR", "Hosur SIPCOT Dispatch Point", "Hosur", 12.7409, 77.8253, False),
]


def cmd_bootstrap_super_admin(args: argparse.Namespace) -> int:
    init_db()
    db = SessionLocal()
    try:
        existing = db.scalar(select(User).where(User.is_platform_super_admin.is_(True)))
        if existing:
            print(f"Platform Super Admin already initialized ({existing.email}). Refusing duplicate bootstrap.")
            return 1

        email = args.email.lower().strip()
        password = args.password or getpass.getpass("Enter Platform Super Admin password (min 10 chars): ")
        if len(password) < 10:
            print("Password must be at least 10 characters.", file=sys.stderr)
            return 2

        mfa_secret = generate_mfa_secret()
        user = User(
            full_name=args.name.strip(),
            email=email,
            password_hash=hash_password(password),
            mfa_secret=mfa_secret,
            mfa_enabled=not args.disable_mfa,
            is_platform_super_admin=True,
        )
        db.add(user)
        db.flush()
        write_audit(
            db,
            scope="PLATFORM",
            actor_id=user.id,
            actor_name=user.full_name,
            actor_role="PLATFORM_SUPER_ADMIN",
            action="PLATFORM_SUPER_ADMIN_BOOTSTRAPPED",
            entity_type="USER",
            entity_id=user.id,
            summary=f"Bootstrapped initial Platform Super Admin {email}",
        )
        db.commit()
        print(f"Bootstrapped Platform Super Admin: {email}")
        if user.mfa_enabled:
            print(f"TOTP MFA Secret (store in authenticator): {mfa_secret}")
        return 0
    finally:
        db.close()


def cmd_seed_demo(args: argparse.Namespace) -> int:
    init_db()
    db = SessionLocal()
    try:
        if db.scalar(select(Organization).where(Organization.slug == "logicore-freight")):
            print("Demo dataset already seeded. Use --reset-demo if refreshing disposable demo data.")
            if not args.reset_demo:
                return 0

        now = datetime.now(timezone.utc)
        org1 = Organization(
            name="LogiCore Freight Logistics",
            slug="logicore-freight",
            region="Tamil Nadu, India",
            subscription_tier="ENTERPRISE",
            active=True,
        )
        org2 = Organization(
            name="Kaveri Express Cargo",
            slug="kaveri-express",
            region="Tamil Nadu, India",
            subscription_tier="GROWTH",
            active=True,
        )
        db.add_all([org1, org2])
        db.flush()

        demo_pass = args.demo_password
        owner1 = User(
            full_name="Nithish",
            email="nithish@logicore.example",
            password_hash=hash_password(demo_pass),
            mfa_enabled=False,
        )
        ops1 = User(
            full_name="Ananya Krishnan",
            email="ananya.ops@logicore.example",
            password_hash=hash_password(demo_pass),
            mfa_enabled=False,
        )
        disp1 = User(
            full_name="Karthik Chennai",
            email="karthik.maa@logicore.example",
            password_hash=hash_password(demo_pass),
            mfa_enabled=False,
        )
        auditor1 = User(
            full_name="Meera Audit",
            email="meera.audit@logicore.example",
            password_hash=hash_password(demo_pass),
            mfa_enabled=False,
        )
        owner2 = User(
            full_name="Raghavan Kaveri",
            email="owner@kaveri.example",
            password_hash=hash_password(demo_pass),
            mfa_enabled=False,
        )
        db.add_all([owner1, ops1, disp1, auditor1, owner2])
        db.flush()

        wh1_list = []
        for code, name, city, lat, lng, active_now in TAMIL_NADU_HUBS:
            wh = Warehouse(
                organization_id=org1.id,
                code=code,
                name=name,
                address=f"{city} Logistics Corridor",
                city=city,
                lat=lat,
                lng=lng,
                active=True,
                is_currently_active=active_now,
            )
            db.add(wh)
            wh1_list.append(wh)

        wh2 = Warehouse(
            organization_id=org2.id,
            code="CJB-K",
            name="Kaveri Coimbatore Depot",
            address="Avinashi Road, Coimbatore",
            city="Coimbatore",
            lat=11.0246,
            lng=77.0079,
            active=True,
            is_currently_active=True,
        )
        db.add(wh2)
        db.flush()

        db.add_all([
            Membership(
                organization_id=org1.id,
                user_id=owner1.id,
                employee_id="EMP-001",
                official_email=owner1.email,
                role="ORG_OWNER",
                allowed_warehouse_ids=[],
                can_invite_staff=True,
            ),
            Membership(
                organization_id=org1.id,
                user_id=ops1.id,
                employee_id="EMP-002",
                official_email=ops1.email,
                role="OPERATIONS_MANAGER",
                allowed_warehouse_ids=[w.id for w in wh1_list],
                can_invite_staff=True,
            ),
            Membership(
                organization_id=org1.id,
                user_id=disp1.id,
                employee_id="EMP-003",
                official_email=disp1.email,
                role="DISPATCHER",
                allowed_warehouse_ids=[wh1_list[0].id],  # Chennai-only scope!
                can_invite_staff=False,
            ),
            Membership(
                organization_id=org1.id,
                user_id=auditor1.id,
                employee_id="EMP-004",
                official_email=auditor1.email,
                role="AUDITOR",
                allowed_warehouse_ids=[w.id for w in wh1_list],
                can_invite_staff=False,
            ),
            Membership(
                organization_id=org2.id,
                user_id=owner2.id,
                employee_id="KEC-001",
                official_email=owner2.email,
                role="ORG_OWNER",
                allowed_warehouse_ids=[],
                can_invite_staff=True,
            ),
        ])

        v1 = Vehicle(
            organization_id=org1.id,
            warehouse_id=wh1_list[0].id,
            registration_number="TN 01 BH 4100",
            vehicle_type="Heavy Truck",
            capacity_kg=5000,
            gps_device_id="GPS-DEV-MAA-01",
        )
        v2 = Vehicle(
            organization_id=org1.id,
            warehouse_id=wh1_list[1].id,
            registration_number="TN 37 BH 4470",
            vehicle_type="Container Truck",
            capacity_kg=7500,
            gps_device_id="GPS-DEV-CJB-02",
        )
        v3 = Vehicle(
            organization_id=org2.id,
            warehouse_id=wh2.id,
            registration_number="TN 38 KA 9001",
            vehicle_type="Mini Truck",
            capacity_kg=2500,
        )
        db.add_all([v1, v2, v3])
        db.flush()

        # Drivers with distinct communication & accessibility preferences (no medical diagnosis stored)
        d1 = Driver(
            organization_id=org1.id,
            warehouse_id=wh1_list[0].id,
            full_name="Karthikeyan Subramanian",
            mobile="+91 98400 11101",
            licence_number="TN01-2021-440192",
            licence_expiry="2028-12-31",
            preferred_language="Tamil",
            preferred_channel="SMS_WEB",
            backup_channel="WAREHOUSE_QR",
            smartphone_available=True,
            tracking_source="BROWSER_GEOLOCATION",
            assigned_vehicle_id=v1.id,
        )
        d2 = Driver(
            organization_id=org1.id,
            warehouse_id=wh1_list[0].id,
            full_name="Senthil Murugan",
            mobile="+91 98400 11102",
            licence_number="TN01-2020-330881",
            licence_expiry="2028-06-30",
            preferred_language="Tamil",
            preferred_channel="VOICE_DTMF",
            backup_channel="SUPERVISED_EXCEPTION",
            smartphone_available=False,  # Feature phone driver
            tracking_source="VEHICLE_HARDWARE",
            assigned_vehicle_id=v2.id,
        )
        d3 = Driver(
            organization_id=org2.id,
            warehouse_id=wh2.id,
            full_name="Arunachalam V",
            mobile="+91 98400 22201",
            licence_number="TN38-2022-881203",
            licence_expiry="2029-03-31",
            preferred_language="English",
            preferred_channel="SMS_WEB",
            backup_channel="WAREHOUSE_QR",
            smartphone_available=True,
            assigned_vehicle_id=v3.id,
        )
        db.add_all([d1, d2, d3])
        db.flush()

        sh1 = Shipment(
            organization_id=org1.id,
            warehouse_id=wh1_list[0].id,
            order_id="ORD-TN-84001",
            tracking_id="SHP-2026-1001",
            public_access_token="trk_pub_demo_chennai_coimbatore_01",
            customer_name="Kaveri Precision Components",
            customer_mobile_masked="+91 98XXX XX410",
            customer_verify_last4="0410",
            pickup_city="Chennai",
            pickup_address=wh1_list[0].address,
            pickup_lat=wh1_list[0].lat,
            pickup_lng=wh1_list[0].lng,
            delivery_city="Coimbatore",
            delivery_address="Peelamedu Industrial Estate, Coimbatore",
            delivery_lat=wh1_list[1].lat,
            delivery_lng=wh1_list[1].lng,
            parcel_category="Industrial Machinery",
            parcel_quantity=4,
            parcel_weight_kg=620.0,
            priority="EXPRESS",
            status="IN_TRANSIT",
            scheduled_dispatch_at=now - timedelta(hours=2),
            original_deadline_at=now + timedelta(hours=4),
            assigned_driver_id=d1.id,
            assigned_vehicle_id=v1.id,
            route_progress=0.46,
            last_lat=12.12,
            last_lng=78.62,
            last_speed_kmh=52.0,
            last_gps_at=now - timedelta(minutes=3),
        )
        sh2 = Shipment(
            organization_id=org1.id,
            warehouse_id=wh1_list[1].id,
            order_id="ORD-TN-84002",
            tracking_id="SHP-2026-1002",
            public_access_token="trk_pub_demo_coimbatore_madurai_02",
            customer_name="Apollo MedSupply",
            customer_mobile_masked="+91 97XXX XX512",
            customer_verify_last4="0512",
            pickup_city="Coimbatore",
            pickup_address=wh1_list[1].address,
            pickup_lat=wh1_list[1].lat,
            pickup_lng=wh1_list[1].lng,
            delivery_city="Madurai",
            delivery_address="Kappalur Pharma Zone, Madurai",
            delivery_lat=wh1_list[3].lat,
            delivery_lng=wh1_list[3].lng,
            parcel_category="Pharmaceuticals",
            parcel_quantity=12,
            parcel_weight_kg=180.0,
            priority="CRITICAL",
            status="IN_TRANSIT",
            tracking_health="TEMPORARY_SIGNAL_LOSS",
            scheduled_dispatch_at=now - timedelta(hours=1),
            original_deadline_at=now + timedelta(hours=5),
            assigned_driver_id=d2.id,
            assigned_vehicle_id=v2.id,
            route_progress=0.35,
            last_lat=10.52,
            last_lng=77.52,
            last_speed_kmh=50.0,
            last_gps_at=now - timedelta(minutes=22),  # 22m signal gap while on-time!
        )
        db.add_all([sh1, sh2])
        db.flush()

        asg1 = DriverAssignment(
            organization_id=org1.id,
            shipment_id=sh1.id,
            driver_id=d1.id,
            vehicle_id=v1.id,
            status="ACTIVE",
            driver_response="ACCEPTED",
            channel_verified=True,
            pickup_confirmed=True,
            location_consent_granted=True,
            tracking_token="drv_demo_tok_1001",
            tracking_token_expires_at=now + timedelta(hours=12),
            assigned_by_user_id=disp1.id,
            activated_at=now - timedelta(hours=2),
        )
        db.add(asg1)
        db.flush()
        sh1.active_assignment_id = asg1.id

        db.add(
            ShipmentEvent(
                organization_id=org1.id,
                shipment_id=sh1.id,
                event_type="SHIPMENT_CREATED",
                title="Shipment Registered",
                description="Registered at Chennai Ambattur Logistics Hub",
                actor=disp1.full_name,
            )
        )
        db.commit()
        print("Seeded 2 fictional companies, 6 Tamil Nadu hubs, 5 users, 3 drivers, and demo shipments.")
        return 0
    finally:
        db.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="LogiCore Backend Management CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p_boot = sub.add_parser("bootstrap-super-admin", help="Bootstrap the single initial Platform Super Admin")
    p_boot.add_argument("--email", required=True)
    p_boot.add_argument("--name", default="LogiCore Platform Operator")
    p_boot.add_argument("--password", default=None)
    p_boot.add_argument("--disable-mfa", action="store_true")

    p_seed = sub.add_parser("seed-demo", help="Seed local disposable demo environment")
    p_seed.add_argument("--demo-password", default="DemoPass!2026")
    p_seed.add_argument("--reset-demo", action="store_true")

    args = parser.parse_args()
    if args.command == "bootstrap-super-admin":
        return cmd_bootstrap_super_admin(args)
    if args.command == "seed-demo":
        return cmd_seed_demo(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
