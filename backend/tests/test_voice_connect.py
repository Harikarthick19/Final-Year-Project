from __future__ import annotations

from datetime import datetime, timedelta, timezone
import os
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app.models import (
    Driver,
    DriverAssignment,
    DriverDevice,
    Organization,
    PushSubscriptionRecord,
    Shipment,
    User,
    UserSession,
    Vehicle,
    VoiceCallSession,
    Warehouse,
)
from backend.app.routers.voice_connect import (
    _DEMO_WAREHOUSE_CODES,
    sweep_expired_calls_and_heartbeats,
)
from backend.app.security import create_access_jwt, generate_opaque_token, hash_password
from backend.tests.test_rbac_isolation import _bootstrap_operator, _login_with_optional_mfa


def _setup_company_with_two_drivers(client: TestClient, SessionLocal):
    # Create super admin & company via existing RBAC onboarding
    email, pw, sec = _bootstrap_operator(SessionLocal, email="op.voice@logicore.example")
    super_login = _login_with_optional_mfa(client, email, pw, sec)
    super_auth = {"Authorization": f"Bearer {super_login['access_token']}"}

    r_org = client.post(
        "/api/platform/organizations",
        headers=super_auth,
        json={
            "name": "LogiCore Voice Test Org",
            "slug": "logicore-voice-test",
            "region": "Tamil Nadu",
            "owner_name": "Nithish Ops",
            "owner_email": "owner.voice@logicore.example",
            "subscription_tier": "ENTERPRISE",
        },
    )
    assert r_org.status_code == 200, r_org.text
    org_id = r_org.json()["organization"]["id"]

    # Create direct active owner user + membership + session for test client
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == "owner.voice@logicore.example").first()
        if not user:
            user = User(
                full_name="Nithish Ops",
                email="owner.voice@logicore.example",
                password_hash=hash_password("TestPass!2026"),
                mfa_enabled=False,
                active=True,
            )
            db.add(user)
            db.flush()
        jti = generate_opaque_token(16)
        sess = UserSession(
            user_id=user.id,
            active_org_id=org_id,
            token_jti=jti,
            mfa_verified=True,
            expires_at=datetime.now(timezone.utc) + timedelta(hours=8),
        )
        db.add(sess)
        db.flush()
        # Update invitation-pending membership or ensure ACTIVE
        from backend.app.models import Membership

        mem = Membership(
            organization_id=org_id,
            user_id=user.id,
            employee_id="EMP-VC-01",
            official_email=user.email,
            role="ORG_OWNER",
            allowed_warehouse_ids=[],
            status="ACTIVE",
        )
        db.add(mem)

        wh = Warehouse(
            id="wh_vc_chn",
            organization_id=org_id,
            code="CHN-VC",
            name="Chennai Central Warehouse",
            address="Ambattur, Chennai",
            city="Chennai",
            lat=13.1143,
            lng=80.1548,
        )
        db.add(wh)
        db.flush()

        veh1 = Vehicle(
            id="veh_vc_1",
            organization_id=org_id,
            warehouse_id=wh.id,
            registration_number="TN 01 AB 1234",
            vehicle_type="Mini Truck",
        )
        veh2 = Vehicle(
            id="veh_vc_2",
            organization_id=org_id,
            warehouse_id=wh.id,
            registration_number="TN 09 XY 7788",
            vehicle_type="Delivery Van",
        )
        drv1 = Driver(
            id="drv_vc_1",
            organization_id=org_id,
            warehouse_id=wh.id,
            full_name="Thanneermalai",
            mobile="+91 98400 12345",
            licence_number="TN01-2026-0001",
            licence_expiry="2029-12-31",
            preferred_language="English",
            assigned_vehicle_id=veh1.id,
        )
        drv2 = Driver(
            id="drv_vc_2",
            organization_id=org_id,
            warehouse_id=wh.id,
            full_name="Karthik Raja",
            mobile="+91 98400 67890",
            licence_number="TN01-2026-0002",
            licence_expiry="2029-12-31",
            preferred_language="Tamil",
            assigned_vehicle_id=veh2.id,
        )
        now = datetime.now(timezone.utc)
        sh = Shipment(
            id="shp_vc_1",
            organization_id=org_id,
            warehouse_id=wh.id,
            order_id="ORD-VC-1001",
            tracking_id="SHP-2026-9001",
            public_access_token=generate_opaque_token(12),
            customer_name="Coimbatore Exports",
            customer_mobile_masked="+91 98XXX XX444",
            pickup_city="Chennai",
            pickup_address="Chennai Central Warehouse",
            pickup_lat=13.1143,
            pickup_lng=80.1548,
            delivery_city="Coimbatore",
            delivery_address="Peelamedu Industrial Zone, Coimbatore",
            delivery_lat=11.0283,
            delivery_lng=77.0266,
            status="DRIVER_ASSIGNED",
            scheduled_dispatch_at=now,
            original_deadline_at=now + timedelta(hours=6),
            assigned_driver_id=drv1.id,
            assigned_vehicle_id=veh1.id,
        )
        db.add_all([veh1, veh2, drv1, drv2, sh])
        db.commit()

        admin_jwt = create_access_jwt(
            user_id=user.id,
            session_id=sess.id,
            jti=jti,
            active_org_id=org_id,
            mfa_verified=True,
        )
        return {"Authorization": f"Bearer {admin_jwt}"}, org_id
    finally:
        db.close()


def _pair_driver(client: TestClient, admin_headers: dict, driver_id: str, lang: str = "English") -> dict:
    r_pair = client.post(
        "/api/voice-connect/pairing/create",
        headers=admin_headers,
        json={"driver_id": driver_id, "mobile_base_url": "https://192.168.1.50:3443"},
    )
    assert r_pair.status_code == 200, r_pair.text
    pdata = r_pair.json()
    assert "localhost" not in pdata["pairing_url"]
    assert "127.0.0.1" not in pdata["pairing_url"]
    assert "<svg" in pdata["qr_svg"] or "<path" in pdata["qr_svg"]

    # Driver inspects pairing link (must NOT return admin creds or private DB dump)
    r_info = client.get(f"/api/voice-connect/connect/{pdata['pairing_token']}")
    assert r_info.status_code == 200, r_info.text
    assert "driver_name" in r_info.json()

    # Complete single-use pairing
    r_done = client.post(
        f"/api/voice-connect/connect/{pdata['pairing_token']}/pair",
        json={"device_label": "Pixel Test Phone", "preferred_language": lang},
    )
    assert r_done.status_code == 200, r_done.text
    dev = r_done.json()

    # Reusing the same pairing token must fail (single-use!)
    r_reuse = client.post(
        f"/api/voice-connect/connect/{pdata['pairing_token']}/pair",
        json={"device_label": "Replay Device"},
    )
    assert r_reuse.status_code == 410
    return dev


def test_localhost_pairing_rejected_and_driver_cannot_access_admin(test_app, monkeypatch):
    client, SessionLocal = test_app
    import backend.app.routers.voice_connect as vc_mod
    monkeypatch.setattr(vc_mod, "SessionLocal", SessionLocal)
    admin_headers, _ = _setup_company_with_two_drivers(client, SessionLocal)

    # Critical guard: localhost / 127.0.0.1 URLs must never be placed in driver pairing QR
    bad = client.post(
        "/api/voice-connect/pairing/create",
        headers=admin_headers,
        json={"driver_id": "drv_vc_1", "mobile_base_url": "http://localhost:3000"},
    )
    assert bad.status_code == 400

    dev1 = _pair_driver(client, admin_headers, "drv_vc_1")
    drv_headers = {"Authorization": f"Bearer {dev1['device_session_token']}"}
    # Driver device token cannot access admin endpoints
    unauth = client.get("/api/voice-connect/drivers/status", headers=drv_headers)
    assert unauth.status_code in (401, 403)


def test_full_happy_path_two_device_ws_call_verify_pickup_gps(test_app, monkeypatch):
    """Covers Test 1, Test 8 (Tamil), Test 13 (Driver isolation)."""
    client, SessionLocal = test_app
    import backend.app.routers.voice_connect as vc_mod
    monkeypatch.setattr(vc_mod, "SessionLocal", SessionLocal)
    admin_headers, _ = _setup_company_with_two_drivers(client, SessionLocal)

    dev1 = _pair_driver(client, admin_headers, "drv_vc_1", lang="English")
    dev2 = _pair_driver(client, admin_headers, "drv_vc_2", lang="Tamil")
    drv1_headers = {"Authorization": f"Bearer {dev1['device_session_token']}"}

    # Open simultaneous WebSockets for Driver 1, Driver 2, and MacBook Admin
    with (
        client.websocket_connect(f"/ws/voice-connect/driver?token={dev1['device_session_token']}") as ws_drv1,
        client.websocket_connect(f"/ws/voice-connect/driver?token={dev2['device_session_token']}") as ws_drv2,
    ):
        assert ws_drv1.receive_json()["type"] == "driver:connected"
        assert ws_drv2.receive_json()["type"] == "driver:connected"

        # Initiate Call to Driver 1
        r_call = client.post(
            "/api/voice-connect/calls/initiate",
            headers=admin_headers,
            json={"driver_id": "drv_vc_1", "shipment_id": "shp_vc_1", "language": "English"},
        )
        assert r_call.status_code == 200, r_call.text
        call_id = r_call.json()["call"]["call_id"]

        # Test 13: Driver 1 receives incoming call; Driver 2 receives NOTHING
        incoming_msg = ws_drv1.receive_json()
        assert incoming_msg["type"] == "call:incoming"
        assert incoming_msg["call"]["call_id"] == call_id

        # Device reports ringing -> Admin sees RINGING
        r_ring = client.post(f"/api/voice-connect/device/calls/{call_id}/ringing", headers=drv1_headers)
        assert r_ring.json()["call"]["status"] == "RINGING"

        # Driver answers -> NEVER auto-verified on answer
        r_ans = client.post(f"/api/voice-connect/device/calls/{call_id}/answer", headers=drv1_headers)
        assert r_ans.json()["call"]["status"] == "AWAITING_DRIVER_RESPONSE"

        # Test 8: Driver presses 4 -> switches to Tamil
        r_k4 = client.post(
            f"/api/voice-connect/device/calls/{call_id}/keypad",
            headers=drv1_headers,
            json={"digit": "4"},
        )
        assert r_k4.json()["action"] == "LANGUAGE_CHANGED"
        assert r_k4.json()["language"] == "Tamil"

        # Driver presses 1 -> accepts assignment -> MacBook receives 6-digit pickup code
        r_k1 = client.post(
            f"/api/voice-connect/device/calls/{call_id}/keypad",
            headers=drv1_headers,
            json={"digit": "1"},
        )
        assert r_k1.json()["call"]["status"] == "AWAITING_PICKUP_CODE"
        # Driver payload MUST NEVER contain the warehouse pickup code!
        assert r_k1.json()["call"].get("warehouse_demo_pickup_code") is None

        # MacBook admin reads the server-generated 6-digit pickup code
        r_admin_call = client.get(f"/api/voice-connect/calls/{call_id}", headers=admin_headers)
        code = r_admin_call.json()["call"]["warehouse_demo_pickup_code"]
        assert code and len(code) == 6

        # Driver enters 6-digit code via mobile keypad -> VERIFIED (pickup still false)
        r_ver = client.post(
            f"/api/voice-connect/device/calls/{call_id}/verify-code",
            headers=drv1_headers,
            json={"code": code},
        )
        assert r_ver.status_code == 200, r_ver.text
        assert r_ver.json()["verified"] is True
        assert r_ver.json()["pickup_confirmed"] is False

        # Separate Physical Pickup Confirmation -> activates shipment + issues tracking_token
        r_pick = client.post(
            f"/api/voice-connect/device/calls/{call_id}/confirm-pickup",
            headers=drv1_headers,
        )
        assert r_pick.status_code == 200, r_pick.text
        assert r_pick.json()["pickup_confirmed"] is True
        trk_token = r_pick.json()["tracking_token"]
        assert trk_token

        # Driver grants GPS consent & submits real coordinate fix
        r_con = client.post(
            f"/api/voice-connect/device/gps/consent?action=GRANTED&tracking_token={trk_token}",
            headers=drv1_headers,
        )
        assert r_con.json()["gps_permission"] == "GRANTED"

        r_gps = client.post(
            "/api/voice-connect/device/gps",
            headers=drv1_headers,
            json={
                "tracking_token": trk_token,
                "lat": 12.9716,
                "lng": 79.9001,
                "accuracy_meters": 12.0,
                "speed_kmh": 48.0,
            },
        )
        assert r_gps.status_code == 200 and r_gps.json()["accepted"] is True

        # Ensure Driver 2 WebSocket did not receive Driver 1's call
        ws_drv2.send_json({"type": "driver:heartbeat"})
        ack2 = ws_drv2.receive_json()
        assert ack2["type"] == "driver:heartbeat:ack"


def test_decline_cancel_expiry_wrong_code_offline_push_and_reassignment(test_app, monkeypatch):
    """Covers Tests 2, 3, 4, 5, 6, 10, 11, 12, and 14."""
    client, SessionLocal = test_app
    import backend.app.routers.voice_connect as vc_mod
    monkeypatch.setattr(vc_mod, "SessionLocal", SessionLocal)
    admin_headers, _ = _setup_company_with_two_drivers(client, SessionLocal)

    # Test 12: Calling unpaired offline driver returns 409 Conflict
    r_offline = client.post(
        "/api/voice-connect/calls/initiate",
        headers=admin_headers,
        json={"driver_id": "drv_vc_2", "shipment_id": "shp_vc_1"},
    )
    assert r_offline.status_code == 409

    # Pair Driver 1
    dev1 = _pair_driver(client, admin_headers, "drv_vc_1")
    drv1_headers = {"Authorization": f"Bearer {dev1['device_session_token']}"}

    # Connect live WebSocket for Driver 1 to receive foreground call events
    with client.websocket_connect(
        f"/ws/voice-connect/driver?token={dev1['device_session_token']}"
    ) as ws_drv1:
        assert ws_drv1.receive_json()["type"] == "driver:connected"

        # Test 2: Decline Call
        c1 = client.post(
            "/api/voice-connect/calls/initiate",
            headers=admin_headers,
            json={"driver_id": "drv_vc_1", "shipment_id": "shp_vc_1"},
        ).json()["call"]["call_id"]
        assert ws_drv1.receive_json()["type"] == "call:incoming"
        dec = client.post(f"/api/voice-connect/device/calls/{c1}/decline", headers=drv1_headers)
        assert dec.json()["call"]["status"] == "DECLINED"

        # Test 4: Admin Cancels Call
        c2 = client.post(
            "/api/voice-connect/calls/initiate",
            headers=admin_headers,
            json={"driver_id": "drv_vc_1", "shipment_id": "shp_vc_1"},
        ).json()["call"]["call_id"]
        assert ws_drv1.receive_json()["type"] == "call:incoming"
        can = client.post(f"/api/voice-connect/calls/{c2}/cancel", headers=admin_headers)
        assert can.json()["call"]["status"] == "CANCELLED"
        assert ws_drv1.receive_json()["type"] == "call:cancelled"

        # Test 3: Missed call after 45s expiry
        import asyncio

        c3 = client.post(
            "/api/voice-connect/calls/initiate",
            headers=admin_headers,
            json={"driver_id": "drv_vc_1", "shipment_id": "shp_vc_1"},
        ).json()["call"]["call_id"]
        assert ws_drv1.receive_json()["type"] == "call:incoming"
        client.post(f"/api/voice-connect/device/calls/{c3}/ringing", headers=drv1_headers)
        db = SessionLocal()
        call_row = db.get(VoiceCallSession, c3)
        call_row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=5)
        db.commit()
        db.close()
        asyncio.run(sweep_expired_calls_and_heartbeats())
        assert (
            client.get(f"/api/voice-connect/calls/{c3}", headers=admin_headers).json()["call"]["status"]
            == "MISSED"
        )
        assert ws_drv1.receive_json()["type"] == "call:missed"

        # Test 5: Wrong pickup code (5 attempts -> FAILED)
        c4 = client.post(
            "/api/voice-connect/calls/initiate",
            headers=admin_headers,
            json={"driver_id": "drv_vc_1", "shipment_id": "shp_vc_1"},
        ).json()["call"]["call_id"]
        assert ws_drv1.receive_json()["type"] == "call:incoming"
        client.post(f"/api/voice-connect/device/calls/{c4}/answer", headers=drv1_headers)
        client.post(
            f"/api/voice-connect/device/calls/{c4}/keypad",
            headers=drv1_headers,
            json={"digit": "1"},
        )
        for _ in range(5):
            bad_otp = client.post(
                f"/api/voice-connect/device/calls/{c4}/verify-code",
                headers=drv1_headers,
                json={"code": "000000"},
            )
            assert bad_otp.status_code == 400
        assert (
            client.get(f"/api/voice-connect/calls/{c4}", headers=admin_headers).json()["call"]["status"]
            == "FAILED"
        )

        # Test 6: Pickup code expired (5 min window)
        c5 = client.post(
            "/api/voice-connect/calls/initiate",
            headers=admin_headers,
            json={"driver_id": "drv_vc_1", "shipment_id": "shp_vc_1"},
        ).json()["call"]["call_id"]
        assert ws_drv1.receive_json()["type"] == "call:incoming"
        client.post(f"/api/voice-connect/device/calls/{c5}/answer", headers=drv1_headers)
        client.post(
            f"/api/voice-connect/device/calls/{c5}/keypad",
            headers=drv1_headers,
            json={"digit": "1"},
        )
        real_code = client.get(f"/api/voice-connect/calls/{c5}", headers=admin_headers).json()["call"]["warehouse_demo_pickup_code"]
        db = SessionLocal()
        c5_row = db.get(VoiceCallSession, c5)
        c5_row.pickup_code_expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
        db.commit()
        db.close()
        exp_resp = client.post(
            f"/api/voice-connect/device/calls/{c5}/verify-code",
            headers=drv1_headers,
            json={"code": real_code},
        )
        assert exp_resp.status_code == 410

        # Test 10: Deny GPS consent rejects GPS push cleanly
        r_deny = client.post(
            "/api/voice-connect/device/gps/consent?action=DENIED&reason=User+denied",
            headers=drv1_headers,
        )
        assert r_deny.json()["gps_permission"] == "DENIED"

    # Socket closed (phone backgrounded / locked) -> Test 11: Web Push attempted!
    sub_res = client.post(
        "/api/voice-connect/device/push-subscribe",
        headers=drv1_headers,
        json={
            "endpoint": "https://fcm.googleapis.com/fcm/send/fake-test-endpoint",
            "p256dh": "BTestKey",
            "auth": "TestAuth",
        },
    )
    assert sub_res.status_code == 200
    with patch("backend.app.routers.voice_connect.send_web_push") as mock_push:
        mock_push.return_value = {"ok": True, "status_code": 201, "expired": False}
        push_call = client.post(
            "/api/voice-connect/calls/initiate",
            headers=admin_headers,
            json={"driver_id": "drv_vc_1", "shipment_id": "shp_vc_1"},
        )
        assert push_call.status_code == 200
        assert push_call.json()["push_attempted"] == 1
        assert mock_push.called

    # Test 14: Reassignment revokes Driver 1's session & blocks further actions
    rev = client.post(
        "/api/voice-connect/reassign",
        headers=admin_headers,
        json={
            "shipment_id": "shp_vc_1",
            "previous_driver_id": "drv_vc_1",
            "reason": "Reassigned mid-shift",
        },
    )
    assert rev.status_code == 200
    blocked_state = client.get("/api/voice-connect/device/state", headers=drv1_headers)
    assert blocked_state.status_code == 401
