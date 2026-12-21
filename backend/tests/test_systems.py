"""Tests for AI Systems routes and role permissions."""

import uuid
import pytest


def test_list_systems_authenticated(client, viewer_headers):
    """Authenticated users can list active AI systems."""
    res = client.get("/api/systems/", headers=viewer_headers)
    assert res.status_code == 200
    body = res.get_json()
    assert "data" in body
    assert isinstance(body["data"], list)
    assert len(body["data"]) > 0
    # Verify core system properties
    first = body["data"][0]
    assert "id" in first or "_id" in first
    assert "name" in first
    assert "domain" in first


def test_get_system_invalid_id(client, viewer_headers):
    """Retrieving a non-existent or malformed system ID returns 404."""
    res = client.get("/api/systems/000000000000000000000000", headers=viewer_headers)
    assert res.status_code == 404


def test_create_system_admin_success(client, admin_headers):
    """Admin users can register a new AI system."""
    sys_name = f"Test Autonomous System {uuid.uuid4().hex[:6]}"
    res = client.post(
        "/api/systems/",
        headers=admin_headers,
        json={
            "name": sys_name,
            "domain": "finance",
            "version": "1.0.0",
            "description": "Integration testing system",
        },
    )
    assert res.status_code == 201
    created = res.get_json()
    assert created["name"] == sys_name
    assert created["domain"] == "finance"


def test_create_system_missing_fields(client, admin_headers):
    """Attempting to create a system without required name or domain returns 400."""
    res = client.post(
        "/api/systems/",
        headers=admin_headers,
        json={"description": "Missing name and domain"},
    )
    assert res.status_code == 400


@pytest.mark.parametrize(
    "path,method",
    [
        ("/api/decisions", "GET"),
        ("/api/decisions", "POST"),
        ("/api/chat", "POST"),
        ("/api/anomalies", "GET"),
    ],
)
def test_cors_preflight_no_redirect(client, path, method):
    """CORS preflight OPTIONS requests without trailing slashes must not return 308."""
    res = client.options(
        path,
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "Content-Type, Authorization",
        },
    )
    assert res.status_code in (200, 204)
    assert res.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"


def test_text_parse_and_simulate_good_vs_risky_and_invalid_input(client, viewer_headers):
    """Parsing plain-text scenarios drives distinct probabilities and invalid categorical inputs return 400."""
    sys_res = client.get("/api/systems/", headers=viewer_headers)
    assert sys_res.status_code == 200
    finance_sys = next(s for s in sys_res.get_json()["data"] if s["domain"] == "finance")

    parse_good = client.post(
        "/api/utils/parse-scenario",
        headers=viewer_headers,
        json={"text": "A 45-year-old applicant with a clean financial history is requesting a $1,000 loan for 6 months."},
    )
    assert parse_good.status_code == 200
    data_good = parse_good.get_json()["data"]
    assert data_good["age"] == 45
    assert data_good["credit_amount"] == 1000.0
    assert data_good["credit_history"] == "A30"

    parse_risky = client.post(
        "/api/utils/parse-scenario",
        headers=viewer_headers,
        json={"text": "A 22-year-old applicant with a poor credit history is requesting a $15,000 loan for 48 months."},
    )
    assert parse_risky.status_code == 200
    data_risky = parse_risky.get_json()["data"]
    assert data_risky["age"] == 22
    assert data_risky["credit_amount"] == 15000.0
    assert data_risky["credit_history"] == "A33"

    sim_good = client.post(
        "/api/decisions/simulate",
        headers=viewer_headers,
        json={"aiSystemId": finance_sys["id"], "inputData": data_good},
    )
    sim_risky = client.post(
        "/api/decisions/simulate",
        headers=viewer_headers,
        json={"aiSystemId": finance_sys["id"], "inputData": data_risky},
    )
    assert sim_good.status_code == 201
    assert sim_risky.status_code == 201

    res_good = sim_good.get_json()
    res_risky = sim_risky.get_json()
    assert res_good["modelProbability"] > res_risky["modelProbability"]
    assert all(f["biasType"] != "distributional_shift" for f in res_good.get("biasFlags", []))

    bad_cat = client.post(
        "/api/decisions/simulate",
        headers=viewer_headers,
        json={"aiSystemId": finance_sys["id"], "inputData": {"checking": "banana"}},
    )
    assert bad_cat.status_code == 400


def test_second_audit_bug_and_deployment_fixes(client, admin_headers, viewer_headers):
    """Covers unsupported domains, rule validation, empty inputs, 404 flags, pagination, contact status, and startup init."""
    # BUG-01: Unsupported domain rejected with 400
    bad_dom = client.post(
        "/api/systems/",
        headers=admin_headers,
        json={"name": "Bad Domain Sys", "domain": "robotics"},
    )
    assert bad_dom.status_code == 400

    sys_res = client.get("/api/systems/", headers=viewer_headers)
    finance_sys = next(s for s in sys_res.get_json()["data"] if s["domain"] == "finance")

    # BUG-05: Invalid governance rule category rejected with 400
    bad_rule = client.post(
        f"/api/systems/{finance_sys['id']}/rules",
        headers=admin_headers,
        json={"name": "Bad Rule", "category": "bogus", "description": "test"},
    )
    assert bad_rule.status_code == 400

    # BUG-02/03: Empty, list, or scalar inputData rejected with 400
    for bad_input in ({}, [], "scalar", 42):
        res = client.post(
            "/api/decisions/simulate",
            headers=viewer_headers,
            json={"aiSystemId": finance_sys["id"], "inputData": bad_input},
        )
        assert res.status_code == 400

    # BUG-08: Missing target returns 404; malformed ID returns 400
    assert client.patch("/api/decisions/000000000000000000000000/flag", headers=admin_headers, json={"flag": True}).status_code == 404
    assert client.patch("/api/decisions/not-an-oid/flag", headers=admin_headers, json={"flag": True}).status_code == 400
    assert client.patch("/api/anomalies/000000000000000000000000/resolve", headers=admin_headers).status_code == 404
    assert client.patch("/api/anomalies/not-an-oid/resolve", headers=admin_headers).status_code == 400

    # BUG-09: Invalid pagination bounds rejected with 400
    assert client.get("/api/decisions?page=0&limit=10", headers=viewer_headers).status_code == 400
    assert client.get("/api/decisions?page=1&limit=500", headers=viewer_headers).status_code == 400
    assert client.get("/api/systems/?page=abc", headers=viewer_headers).status_code == 400

    # BUG-10: Contact returns honest LOGGED status
    contact_res = client.post(
        "/api/contact",
        json={"name": "Auditor", "email": "auditor@example.com", "message": "Hello"},
    )
    assert contact_res.status_code == 201
    assert contact_res.get_json()["status"] == "LOGGED"

    # DEP-01: ensure_startup_initialized invokes DB setup & indexes idempotently
    from unittest.mock import patch
    import app as app_mod

    app_mod._initialized = False
    with patch.object(app_mod, "connect_mongodb") as mock_conn, patch.object(app_mod, "_ensure_indexes") as mock_idx:
        app_mod.ensure_startup_initialized()
        app_mod.ensure_startup_initialized()  # second call is a no-op
        assert mock_conn.call_count == 1
        assert mock_idx.call_count == 1
