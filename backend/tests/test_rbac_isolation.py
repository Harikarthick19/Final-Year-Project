from __future__ import annotations

import pyotp
from fastapi.testclient import TestClient

from backend.app.models import User
from backend.app.security import generate_mfa_secret, hash_password


def _bootstrap_operator(SessionLocal, email: str = "super@logicore.example", password: str = "SuperSecret!2026"):
    db = SessionLocal()
    try:
        secret = generate_mfa_secret()
        u = User(
            full_name="LogiCore Operator",
            email=email,
            password_hash=hash_password(password),
            mfa_secret=secret,
            mfa_enabled=True,
            is_platform_super_admin=True,
        )
        db.add(u)
        db.commit()
        return email, password, secret
    finally:
        db.close()


def _login_with_optional_mfa(client: TestClient, email: str, password: str, secret: str | None = None) -> dict:
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    body = r.json()
    if body.get("mfa_required"):
        assert secret is not None
        code = pyotp.TOTP(secret).now()
        r2 = client.post("/api/auth/mfa/verify", json={"mfa_token": body["mfa_token"], "code": code})
        assert r2.status_code == 200, r2.text
        return r2.json()
    return body


def test_first_acceptance_two_companies_warehouse_scope_and_suspension(test_app):
    client, SessionLocal = test_app
    op_email, op_pass, op_secret = _bootstrap_operator(SessionLocal)
    op_auth = _login_with_optional_mfa(client, op_email, op_pass, op_secret)
    op_hdr = {"Authorization": f"Bearer {op_auth['access_token']}"}

    # 1. Platform operator creates two fictional companies and invites their owners
    r_org1 = client.post(
        "/api/platform/organizations",
        headers=op_hdr,
        json={
            "name": "Alpha Logistics Pvt Ltd",
            "slug": "alpha-logistics",
            "owner_name": "Arjun Owner",
            "owner_email": "owner.alpha@example.com",
            "owner_employee_id": "AL-001",
        },
    )
    assert r_org1.status_code == 200, r_org1.text
    org1_id = r_org1.json()["organization"]["id"]
    inv1_tok = r_org1.json()["owner_invitation"]["dev_action_url"].split("/invite/")[1]

    r_org2 = client.post(
        "/api/platform/organizations",
        headers=op_hdr,
        json={
            "name": "Beta Freight Corp",
            "slug": "beta-freight",
            "owner_name": "Bala Owner",
            "owner_email": "owner.beta@example.com",
            "owner_employee_id": "BF-001",
        },
    )
    assert r_org2.status_code == 200
    org2_id = r_org2.json()["organization"]["id"]
    inv2_tok = r_org2.json()["owner_invitation"]["dev_action_url"].split("/invite/")[1]

    # Platform operator has NO routine access to tenant shipments
    r_op_ship = client.get("/api/shipments", headers={**op_hdr, "X-Organization-Id": org1_id})
    assert r_op_ship.status_code == 403

    # 2. Owners accept invitations with private passwords + MFA
    acc1 = client.post(
        f"/api/auth/invitations/{inv1_tok}/accept",
        json={"password": "OwnerAlpha!2026", "enable_mfa": True},
    )
    assert acc1.status_code == 200, acc1.text
    owner1_secret = acc1.json()["mfa_secret"]

    acc2 = client.post(
        f"/api/auth/invitations/{inv2_tok}/accept",
        json={"password": "OwnerBeta!2026", "enable_mfa": True},
    )
    assert acc2.status_code == 200
    owner2_secret = acc2.json()["mfa_secret"]

    # Token cannot be reused
    assert (
        client.post(
            f"/api/auth/invitations/{inv1_tok}/accept",
            json={"password": "OwnerAlpha!2026", "enable_mfa": True},
        ).status_code
        == 410
    )

    o1_auth = _login_with_optional_mfa(client, "owner.alpha@example.com", "OwnerAlpha!2026", owner1_secret)
    o1_hdr = {"Authorization": f"Bearer {o1_auth['access_token']}"}
    o2_auth = _login_with_optional_mfa(client, "owner.beta@example.com", "OwnerBeta!2026", owner2_secret)
    o2_hdr = {"Authorization": f"Bearer {o2_auth['access_token']}"}

    # Owner 1 creates two warehouses in Alpha: Chennai & Madurai
    wh_maa = client.post(
        "/api/warehouses",
        headers=o1_hdr,
        json={"code": "MAA", "name": "Chennai Hub", "address": "Ambattur", "city": "Chennai", "lat": 13.11, "lng": 80.15},
    ).json()["id"]
    wh_ixm = client.post(
        "/api/warehouses",
        headers=o1_hdr,
        json={"code": "IXM", "name": "Madurai Hub", "address": "Kappalur", "city": "Madurai", "lat": 9.83, "lng": 78.02},
    ).json()["id"]

    # Owner 1 invites Operations Manager (both hubs) and Chennai-only Dispatcher
    inv_ops = client.post(
        "/api/team/invitations",
        headers=o1_hdr,
        json={
            "full_name": "Ops Manager",
            "employee_id": "AL-002",
            "email": "ops.alpha@example.com",
            "role": "OPERATIONS_MANAGER",
            "allowed_warehouse_ids": [wh_maa, wh_ixm],
            "can_invite_staff": True,
        },
    ).json()["dev_action_url"].split("/invite/")[1]

    inv_disp = client.post(
        "/api/team/invitations",
        headers=o1_hdr,
        json={
            "full_name": "Chennai Dispatcher",
            "employee_id": "AL-003",
            "email": "disp.maa@example.com",
            "role": "DISPATCHER",
            "allowed_warehouse_ids": [wh_maa],
            "can_invite_staff": False,
        },
    ).json()["dev_action_url"].split("/invite/")[1]

    ops_sec = client.post(f"/api/auth/invitations/{inv_ops}/accept", json={"password": "OpsAlpha!2026"}).json()["mfa_secret"]
    disp_sec = client.post(f"/api/auth/invitations/{inv_disp}/accept", json={"password": "DispAlpha!2026"}).json()["mfa_secret"]

    disp_auth = _login_with_optional_mfa(client, "disp.maa@example.com", "DispAlpha!2026", disp_sec)
    disp_hdr = {"Authorization": f"Bearer {disp_auth['access_token']}"}
    ops_auth = _login_with_optional_mfa(client, "ops.alpha@example.com", "OpsAlpha!2026", ops_sec)
    ops_hdr = {"Authorization": f"Bearer {ops_auth['access_token']}"}

    # Chennai dispatcher creates a shipment in Chennai -> succeeds
    r_shp_maa = client.post(
        "/api/shipments",
        headers=disp_hdr,
        json={
            "order_id": "ORD-MAA-1",
            "warehouse_id": wh_maa,
            "customer_name": "Client A",
            "pickup_city": "Chennai",
            "pickup_address": "Ambattur",
            "pickup_lat": 13.11,
            "pickup_lng": 80.15,
            "delivery_city": "Coimbatore",
            "delivery_address": "Avinashi Rd",
            "delivery_lat": 11.02,
            "delivery_lng": 77.01,
        },
    )
    assert r_shp_maa.status_code == 200, r_shp_maa.text
    maa_shipment_id = r_shp_maa.json()["id"]

    # Ops manager creates a shipment in Madurai (unassigned to Chennai dispatcher)
    ixm_shipment_id = client.post(
        "/api/shipments",
        headers=ops_hdr,
        json={
            "order_id": "ORD-IXM-2",
            "warehouse_id": wh_ixm,
            "customer_name": "Client B",
            "pickup_city": "Madurai",
            "pickup_address": "Kappalur",
            "pickup_lat": 9.83,
            "pickup_lng": 78.02,
            "delivery_city": "Salem",
            "delivery_address": "Omalur",
            "delivery_lat": 11.74,
            "delivery_lng": 78.04,
        },
    ).json()["id"]

    # 3. Verify isolation:
    # (a) Beta Freight (another company) cannot access Alpha's shipment
    assert client.get(f"/api/shipments/{maa_shipment_id}", headers=o2_hdr).status_code == 404
    assert client.get(f"/api/shipments/{maa_shipment_id}", headers={**o2_hdr, "X-Organization-Id": org1_id}).status_code == 403

    # (b) Chennai-only dispatcher cannot access Madurai shipment
    assert client.get(f"/api/shipments/{ixm_shipment_id}", headers=disp_hdr).status_code == 403
    visible_ids = {s["id"] for s in client.get("/api/shipments", headers=disp_hdr).json()}
    assert maa_shipment_id in visible_ids and ixm_shipment_id not in visible_ids

    # 4. Suspend dispatcher -> active session immediately revoked!
    members = client.get("/api/team/members", headers=o1_hdr).json()["members"]
    disp_mem_id = next(m["id"] for m in members if m["email"] == "disp.maa@example.com")
    assert (
        client.patch(
            f"/api/team/members/{disp_mem_id}/status",
            headers=o1_hdr,
            json={"status": "SUSPENDED", "reason": "Acceptance test suspension"},
        ).status_code
        == 200
    )
    assert client.get(f"/api/shipments/{maa_shipment_id}", headers=disp_hdr).status_code == 401
    assert client.post("/api/auth/login", json={"email": "disp.maa@example.com", "password": "DispAlpha!2026"}).status_code == 403

    # Protect last active owner from suspension
    owner_mem_id = next(m["id"] for m in members if m["email"] == "owner.alpha@example.com")
    assert (
        client.patch(
            f"/api/team/members/{owner_mem_id}/status",
            headers=o1_hdr,
            json={"status": "SUSPENDED"},
        ).status_code
        == 409
    )
