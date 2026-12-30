from __future__ import annotations

from backend.tests.test_driver_verification import _setup_company_with_shipment


def test_ai_predictions_simulation_assistant_route_and_driver_recommendation(test_app):
    client, SessionLocal = test_app
    o_hdr, d_hdr, shp_id, _asg_id, _drv_tok = _setup_company_with_shipment(client, SessionLocal)
    shp = client.get(f"/api/shipments/{shp_id}", headers=d_hdr).json()

    # 1. Prediction & Explanation endpoint
    pred = client.post("/api/ai/predict/eta", headers=d_hdr, json={"shipment_id": shp_id})
    assert pred.status_code == 200
    assert pred.json()["tracking_id"] == shp["tracking_id"]
    assert "factors" in pred.json()

    exp = client.get(f"/api/ai/explanations/{shp_id}", headers=d_hdr)
    assert exp.status_code == 200 and exp.json()["units"] == "minutes"

    # 2. Isolated simulation: "GPS absent for 20 minutes, truck arrives on time"
    sim = client.post(
        "/api/ai/simulation/start",
        headers=o_hdr,
        json={
            "origin_city": "Chennai",
            "destination_city": "Coimbatore",
            "distance_km": 495.0,
            "speed_kmh": 54.0,
            "gps_gap_minutes": 20.0,
            "traffic_factor": 1.0,
            "actual_late": False,
        },
    ).json()
    assert sim["isolated_simulation"] is True
    assert sim["affects_live_records"] is False
    assert sim["a1_original_rules"]["predicts_late"] is True  # False alert from >15m gap!
    assert sim["a2_improved_rules"]["predicts_late"] is False
    assert sim["a2_improved_rules"]["tracking_health"] == "TEMPORARY_SIGNAL_LOSS"

    # 3. Route optimisation (Dijkstra vs A*)
    rt = client.post(
        "/api/ai/optimise/route",
        headers=d_hdr,
        json={"origin_lat": 13.11, "origin_lng": 80.15, "dest_lat": 11.02, "dest_lng": 77.02},
    ).json()
    assert rt["dijkstra"]["distance_km"] > 0
    assert rt["astar"]["distance_km"] == rt["dijkstra"]["distance_km"]

    # 4. LogiCore AI assistant (English + Tamil fallback when Ollama absent)
    asst_en = client.post(
        "/api/ai/assistant/query",
        headers=d_hdr,
        json={"query": "Which shipments are at risk today?", "language": "English"},
    ).json()
    assert "mode" in asst_en and "answer" in asst_en

    asst_ta = client.post(
        "/api/ai/assistant/query",
        headers=d_hdr,
        json={"query": "Explain failed pickup or stale GPS in Tamil", "language": "Tamil"},
    ).json()
    assert asst_ta["language"] == "Tamil"
