from __future__ import annotations

from backend.app.security import sign_webhook_payload
from backend.tests.test_rbac_isolation import _bootstrap_operator, _login_with_optional_mfa


def _setup_company_with_shipment(client, SessionLocal):
    op_email, op_pass, op_sec = _bootstrap_operator(SessionLocal)
    op_tok = _login_with_optional_mfa(client, op_email, op_pass, op_sec)["access_token"]
    op_hdr = {"Authorization": f"Bearer {op_tok}"}

    r_org = client.post(
        "/api/platform/organizations",
        headers=op_hdr,
        json={
            "name": "Tamil Freight",
            "slug": "tamil-freight",
            "owner_name": "Owner",
            "owner_email": "owner.tf@example.com",
        },
    )
    inv_tok = r_org.json()["owner_invitation"]["dev_action_url"].split("/invite/")[1]
    o_sec = client.post(f"/api/auth/invitations/{inv_tok}/accept", json={"password": "OwnerTF!2026"}).json()["mfa_secret"]
    o_tok = _login_with_optional_mfa(client, "owner.tf@example.com", "OwnerTF!2026", o_sec)["access_token"]
    o_hdr = {"Authorization": f"Bearer {o_tok}"}

    wh_id = client.post(
        "/api/warehouses",
        headers=o_hdr,
        json={"code": "MAA", "name": "Chennai Hub", "address": "Ambattur", "city": "Chennai", "lat": 13.11, "lng": 80.15},
    ).json()["id"]

    # Add a dispatcher + an operations manager (different person for two-person rule)
    d_inv = client.post(
        "/api/team/invitations",
        headers=o_hdr,
        json={
            "full_name": "Disp One",
            "employee_id": "TF-02",
            "email": "disp.tf@example.com",
            "role": "DISPATCHER",
            "allowed_warehouse_ids": [wh_id],
        },
    ).json()["dev_action_url"].split("/invite/")[1]
    d_sec = client.post(f"/api/auth/invitations/{d_inv}/accept", json={"password": "DispTF!2026"}).json()["mfa_secret"]
    d_tok = _login_with_optional_mfa(client, "disp.tf@example.com", "DispTF!2026", d_sec)["access_token"]
    d_hdr = {"Authorization": f"Bearer {d_tok}"}

    drv_id = client.post(
        "/api/drivers",
        headers=d_hdr,
        json={
            "warehouse_id": wh_id,
            "full_name": "Murugan S",
            "mobile": "+91 98400 77777",
            "licence_number": "TN01-2021-998877",
            "licence_expiry": "2029-12-31",
            "preferred_language": "Tamil",
            "preferred_channel": "SMS_WEB",
            "smartphone_available": True,
        },
    ).json()["id"]

    veh_id = client.post(
        "/api/vehicles",
        headers=o_hdr,
        json={"warehouse_id": wh_id, "registration_number": "TN 01 AA 1234", "vehicle_type": "Mini Truck"},
    ).json()["id"]

    shp = client.post(
        "/api/shipments",
        headers=d_hdr,
        json={
            "order_id": "ORD-TF-100",
            "warehouse_id": wh_id,
            "customer_name": "Customer X",
            "pickup_city": "Chennai",
            "pickup_address": "Ambattur",
            "pickup_lat": 13.11,
            "pickup_lng": 80.15,
            "delivery_city": "Salem",
            "delivery_address": "Omalur",
            "delivery_lat": 11.74,
            "delivery_lng": 78.04,
            "assigned_driver_id": drv_id,
            "assigned_vehicle_id": veh_id,
        },
    ).json()

    return o_hdr, d_hdr, shp["id"], shp["assignment"]["assignment_id"], shp["assignment"]["tracking_token"]


def test_second_acceptance_silent_tamil_pickup_dtmf_and_two_person_exception(test_app):
    client, SessionLocal = test_app
    o_hdr, d_hdr, shp_id, asg_id, drv_tok = _setup_company_with_shipment(client, SessionLocal)

    # 1. Silent Tamil verification flow (no audio required)
    assert client.post(
        f"/api/driver/{drv_tok}/respond",
        json={"response": "ACCEPT", "language": "Tamil"},
    ).status_code == 200

    # Confirming pickup before verification must fail
    assert client.post(
        f"/api/driver/{drv_tok}/confirm-pickup",
        json={"consignment_ok": True, "vehicle_ok": True},
    ).status_code == 403

    ch = client.post(
        "/api/verification/issue",
        headers=d_hdr,
        json={"assignment_id": asg_id, "channel": "SMS_WEB", "language": "Tamil"},
    ).json()
    code = ch["dev_simulated_code"]
    assert len(code) == 6

    # Wrong OTP fails
    assert client.post(f"/api/driver/{drv_tok}/verify", json={"code": "000000"}).status_code == 400
    # Valid OTP verifies silently
    assert client.post(f"/api/driver/{drv_tok}/verify", json={"code": code}).json()["channel_verified"] is True
    # Separate physical pickup confirmation succeeds
    res_p = client.post(
        f"/api/driver/{drv_tok}/confirm-pickup",
        json={"consignment_ok": True, "vehicle_ok": True},
    )
    assert res_p.status_code == 200
    assert res_p.json()["shipment_status"] == "PICKUP_CONFIRMED"

    # 2. DTMF pressing 1 alone never releases cargo
    dtmf_only = client.post(f"/api/driver/{drv_tok}/dtmf", json={"digit": "1"}).json()
    assert dtmf_only["pickup_confirmed"] is False

    # 3. Warehouse QR single-use check
    # Wait past cooldown or switch channel to WAREHOUSE_QR (channel switch bypasses cooldown)
    qr_ch = client.post(
        "/api/verification/issue",
        headers=d_hdr,
        json={"assignment_id": asg_id, "channel": "WAREHOUSE_QR", "language": "Tamil"},
    ).json()
    assert client.post(
        "/api/verification/qr-verify",
        json={"qr_token": qr_ch["dev_simulated_qr_token"], "supervised_staff_verified": True},
    ).status_code == 200
    # Single-use: second scan fails
    assert client.post(
        "/api/verification/qr-verify",
        json={"qr_token": qr_ch["dev_simulated_qr_token"], "supervised_staff_verified": True},
    ).status_code == 410

    # 4. Dead phone two-person exception (requester cannot approve own exception!)
    exc_id = client.post(
        "/api/verification/exceptions/request",
        headers=o_hdr,
        json={
            "assignment_id": asg_id,
            "reason": "Driver phone battery dead at loading dock",
            "driver_acknowledgement": "Signed paper manifest #44",
        },
    ).json()["exception_id"]
    # Self-approval rejected with 403
    assert client.post(
        f"/api/verification/exceptions/{exc_id}/decide",
        headers=o_hdr,
        json={"decision": "APPROVED"},
    ).status_code == 403

    # 5. Signed provider callback deduplication
    raw_body = b'{"provider":"EXOTEL_SIM","event":"DELIVERED"}'
    sig = sign_webhook_payload(raw_body)
    h = {"X-LogiCore-Signature": sig, "X-Idempotency-Key": "evt_unique_1", "Content-Type": "application/json"}
    r1 = client.post("/api/webhooks/voice", content=raw_body, headers=h)
    r2 = client.post("/api/webhooks/voice", content=raw_body, headers=h)
    assert r1.json()["deduplicated"] is False
    assert r2.json()["deduplicated"] is True
