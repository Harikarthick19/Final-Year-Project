from __future__ import annotations

from datetime import datetime, timedelta, timezone

from backend.tests.test_driver_verification import _setup_company_with_shipment


def test_tracking_consent_jump_filter_handover_revocation_and_customer_privacy(test_app):
    client, SessionLocal = test_app
    o_hdr, d_hdr, shp_id, asg_id, drv_tok = _setup_company_with_shipment(client, SessionLocal)

    # Verify & confirm pickup first
    client.post(f"/api/driver/{drv_tok}/respond", json={"response": "ACCEPT"})
    code = client.post(
        "/api/verification/issue",
        headers=d_hdr,
        json={"assignment_id": asg_id, "channel": "SMS_WEB", "language": "English"},
    ).json()["dev_simulated_code"]
    client.post(f"/api/driver/{drv_tok}/verify", json={"code": code})
    client.post(f"/api/driver/{drv_tok}/confirm-pickup", json={"consignment_ok": True, "vehicle_ok": True})

    # GPS update rejected without consent
    assert (
        client.post(
            "/api/tracking/location",
            json={"token": drv_tok, "lat": 12.8, "lng": 79.8, "source": "BROWSER_GEOLOCATION"},
        ).status_code
        == 403
    )

    # Grant consent -> GPS accepted
    assert client.post(f"/api/driver/{drv_tok}/consent", json={"action": "GRANTED"}).json()["location_consent_granted"] is True
    t1 = datetime.now(timezone.utc) - timedelta(minutes=10)
    r_gps = client.post(
        "/api/tracking/location",
        json={"token": drv_tok, "lat": 12.8, "lng": 79.8, "speed_kmh": 54.0, "event_timestamp": t1.isoformat()},
    )
    assert r_gps.status_code == 200 and r_gps.json()["accepted"] is True

    # Impossible speed jump (>180 km/h across huge distance in 1 minute) rejected safely
    t2 = t1 + timedelta(minutes=1)
    r_jump = client.post(
        "/api/tracking/location",
        json={"token": drv_tok, "lat": 9.8, "lng": 77.0, "speed_kmh": 55.0, "event_timestamp": t2.isoformat()},
    )
    assert r_jump.status_code == 200 and r_jump.json()["accepted"] is False
    assert r_jump.json()["reason"] == "IMPOSSIBLE_SPEED_JUMP"

    # Withdrawing consent marks tracking_health=TRACKING_UNAVAILABLE without inventing lateness
    r_wd = client.post(f"/api/driver/{drv_tok}/consent", json={"action": "WITHDRAWN"})
    assert r_wd.json()["tracking_health"] == "TRACKING_UNAVAILABLE"

    # Re-enable consent, then reassign driver mid-corridor
    client.post(f"/api/driver/{drv_tok}/consent", json={"action": "GRANTED"})
    shp_before = client.get(f"/api/shipments/{shp_id}", headers=d_hdr).json()
    wh_id = shp_before["warehouse_id"]

    new_drv_id = client.post(
        "/api/drivers",
        headers=d_hdr,
        json={
            "warehouse_id": wh_id,
            "full_name": "Replacement Driver",
            "mobile": "+91 98400 99999",
            "licence_number": "TN01-2023-112233",
            "licence_expiry": "2030-01-01",
            "preferred_language": "English",
        },
    ).json()["id"]

    re_res = client.post(
        f"/api/shipments/{shp_id}/reassign",
        headers=d_hdr,
        json={"new_driver_id": new_drv_id, "reason": "Duty hours limit"},
    ).json()
    assert re_res["tracking_id"] == shp_before["tracking_id"]
    assert re_res["vehicle_id"] == shp_before["assigned_vehicle_id"]
    new_tok = re_res["tracking_token"]
    new_asg_id = re_res["handover_assignment_id"]

    # New driver verifies & confirms pickup -> atomically revokes old driver's token
    new_code = client.post(
        "/api/verification/issue",
        headers=d_hdr,
        json={"assignment_id": new_asg_id, "channel": "SMS_WEB", "language": "English"},
    ).json()["dev_simulated_code"]
    client.post(f"/api/driver/{new_tok}/verify", json={"code": new_code})
    client.post(f"/api/driver/{new_tok}/confirm-pickup", json={"consignment_ok": True, "vehicle_ok": True})

    # Old driver's token must be rejected!
    assert (
        client.post(
            "/api/tracking/location",
            json={"token": drv_tok, "lat": 12.5, "lng": 79.4, "source": "BROWSER_GEOLOCATION"},
        ).status_code
        == 403
    )

    # Customer public tracking: predictable ID requires verify_last4, opaque token works directly, zero PII leaked
    pub_tok = shp_before["public_access_token"]
    trk_id = shp_before["tracking_id"]
    assert client.get(f"/api/tracking/{trk_id}").json()["verification_required"] is True
    pub = client.get(f"/api/tracking/{pub_tok}").json()
    assert pub["verification_required"] is False
    assert "mobile" not in str(pub).lower()
    assert "licence" not in str(pub).lower()

    # Delivery ends tracking & releases driver/vehicle
    assert client.post(f"/api/shipments/{shp_id}/deliver", headers=d_hdr).json()["status"] == "DELIVERED"
    assert (
        client.post(
            "/api/tracking/location",
            json={"token": new_tok, "lat": 11.74, "lng": 78.04, "source": "BROWSER_GEOLOCATION"},
        ).status_code
        == 403
    )
