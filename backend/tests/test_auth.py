"""Tests for authentication routes, JWT verification, and RBAC privilege separation."""

import base64
import json
import uuid
from datetime import datetime, timezone, timedelta
import jwt as pyjwt
import pytest


def test_register_invalid_email(client):
    """Registration with invalid email format must be rejected with 400."""
    res = client.post(
        "/api/auth/register",
        json={"email": "not-an-email", "password": "securepassword123"},
    )
    assert res.status_code == 400
    data = res.get_json()
    assert "error" in data


def test_register_short_password(client):
    """Registration with password shorter than 8 characters must be rejected with 400."""
    res = client.post(
        "/api/auth/register",
        json={"email": "valid@example.com", "password": "1234567"},
    )
    assert res.status_code == 400
    data = res.get_json()
    assert "Password must be at least 8 characters" in data["error"]


def test_password_over_72_utf8_bytes_rejected(client):
    """Passwords exceeding 72 UTF-8 bytes must return 400 instead of silently truncating."""
    long_pw = "é" * 37  # 74 UTF-8 bytes, 37 characters
    res = client.post(
        "/api/auth/register",
        json={"email": f"long_{uuid.uuid4().hex[:6]}@example.com", "password": long_pw},
    )
    assert res.status_code == 400
    assert "72" in res.get_json()["error"]

    login_res = client.post(
        "/api/auth/login",
        json={"email": "anyone@example.com", "password": long_pw},
    )
    assert login_res.status_code == 401
    assert "Invalid credentials" in login_res.get_json()["error"]


def test_register_success(client):
    """Successful registration creates user as VIEWER and returns JWT token."""
    unique_email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    res = client.post(
        "/api/auth/register",
        json={"email": unique_email, "password": "supersecretpassword123"},
    )
    assert res.status_code == 201
    data = res.get_json()
    assert "token" in data
    assert "user" in data
    assert data["user"]["email"] == unique_email
    assert data["user"]["role"] == "VIEWER"


@pytest.mark.parametrize("email_prefix", ["admin@neurocloak.com", "thanvikreddy2@gmail.com"])
def test_register_former_admin_emails_get_viewer_only(client, email_prefix):
    """Registering formerly whitelisted admin emails must assign VIEWER role, never ADMIN."""
    local, domain = email_prefix.split("@")
    email = f"{local}"
    # If already registered in persistent DB, test a fresh domain or skip duplicate cleanly
    res = client.post(
        "/api/auth/register",
        json={"email": email_prefix, "password": "supersecretpassword123"},
    )
    if res.status_code == 400 and res.get_json().get("error") == "User already exists":
        # Create unique variant with same local part to verify no hardcoded promotion
        res = client.post(
            "/api/auth/register",
            json={"email": f"{local}+{uuid.uuid4().hex[:6]}@{domain}", "password": "supersecretpassword123"},
        )
    assert res.status_code == 201
    data = res.get_json()
    assert data["user"]["role"] == "VIEWER"

    # Verify this newly registered user cannot perform admin actions
    admin_res = client.post(
        "/api/systems/",
        headers={"Authorization": f"Bearer {data['token']}"},
        json={"name": "Unauthorized System", "domain": "finance"},
    )
    assert admin_res.status_code == 403


def test_login_invalid_credentials(client):
    """Login with non-existent credentials must return 401."""
    res = client.post(
        "/api/auth/login",
        json={"email": "nonexistent_user_999@example.com", "password": "wrongpassword"},
    )
    assert res.status_code == 401
    data = res.get_json()
    assert "error" in data


def test_auth_me_unauthorized(client):
    """Unauthenticated call to /api/auth/me must return 401."""
    res = client.get("/api/auth/me")
    assert res.status_code == 401


def test_forged_token_rejected_with_401(client):
    """Tokens signed with an attacker key (including Firebase-shaped claims) must return 401."""
    forged_token = pyjwt.encode(
        {
            "sub": "forged-admin-uid",
            "userId": "forged-admin-uid",
            "email": "thanvikreddy2@gmail.com",
            "iss": "https://securetoken.google.com/neurocloak",
            "aud": "neurocloak",
            "role": "ADMIN",
            "exp": datetime.now(timezone.utc) + timedelta(hours=1),
        },
        "attacker-random-signing-key",
        algorithm="HS256",
    )

    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged_token}"})
    assert me_res.status_code == 401

    sys_res = client.post(
        "/api/systems/",
        headers={"Authorization": f"Bearer {forged_token}"},
        json={"name": "Forged Admin System", "domain": "finance"},
    )
    assert sys_res.status_code == 401


def test_unsigned_alg_none_token_rejected_with_401(client):
    """Unsigned JWTs (alg=none) must be rejected with 401."""
    header = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).rstrip(b"=").decode()
    payload = base64.urlsafe_b64encode(
        json.dumps({"userId": "forged-uid", "role": "ADMIN", "iss": "https://securetoken.google.com/neurocloak"}).encode()
    ).rstrip(b"=").decode()
    unsigned_token = f"{header}.{payload}."

    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {unsigned_token}"})
    assert res.status_code == 401


def test_socket_rejects_forged_token(flask_app, admin_token):
    """Socket.IO connection handler must reject forged tokens and accept valid signed JWTs."""
    from services.socket_service import handle_connect

    forged_token = pyjwt.encode(
        {
            "sub": "forged-uid",
            "email": "admin@neurocloak.com",
            "iss": "https://securetoken.google.com/neurocloak",
            "aud": "neurocloak",
        },
        "wrong-secret-key",
        algorithm="HS256",
    )

    with flask_app.test_request_context("/"):
        assert handle_connect({"token": forged_token}) is False
        assert handle_connect({"token": admin_token}) is True


def test_promote_admin_script(client, flask_app):
    """One-off promote_admin helper promotes an existing VIEWER to ADMIN."""
    from scripts.promote_admin import promote_user_to_admin

    email = f"promote_{uuid.uuid4().hex[:8]}@example.com"
    reg_res = client.post(
        "/api/auth/register",
        json={"email": email, "password": "supersecurepassword123"},
    )
    assert reg_res.status_code == 201
    assert reg_res.get_json()["user"]["role"] == "VIEWER"

    assert promote_user_to_admin(email) is True
    assert promote_user_to_admin("missing_user@example.com") is False

    login_res = client.post(
        "/api/auth/login",
        json={"email": email, "password": "supersecurepassword123"},
    )
    assert login_res.status_code == 200
    assert login_res.get_json()["user"]["role"] == "ADMIN"


def test_viewer_cannot_read_other_users_decisions(client, admin_headers):
    """A VIEWER user must only see their own decisions and receive 403 for another user's decision."""
    user_a = client.post(
        "/api/auth/register",
        json={"email": f"user_a_{uuid.uuid4().hex[:6]}@example.com", "password": "supersecurepassword123"},
    ).get_json()
    user_b = client.post(
        "/api/auth/register",
        json={"email": f"user_b_{uuid.uuid4().hex[:6]}@example.com", "password": "supersecurepassword123"},
    ).get_json()

    headers_a = {"Authorization": f"Bearer {user_a['token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['token']}"}

    sys_res = client.get("/api/systems/", headers=headers_a)
    finance_sys = next(s for s in sys_res.get_json()["data"] if s["domain"] == "finance")

    sim_res = client.post(
        "/api/decisions/simulate",
        headers=headers_a,
        json={"aiSystemId": finance_sys["id"], "inputData": {"credit_amount": 2500, "duration_months": 12}},
    )
    assert sim_res.status_code == 201
    dec_id = sim_res.get_json()["id"]

    # User B cannot list User A's decision or fetch it by ID
    list_b = client.get("/api/decisions", headers=headers_b).get_json()["data"]
    assert all(d["id"] != dec_id for d in list_b)

    get_b = client.get(f"/api/decisions/{dec_id}", headers=headers_b)
    assert get_b.status_code == 403

    # Admin can inspect any decision
    get_admin = client.get(f"/api/decisions/{dec_id}", headers=admin_headers)
    assert get_admin.status_code == 200


def test_auth_me_authorized(client):
    """Authenticated call to /api/auth/me returns caller details."""
    unique_email = f"me_test_{uuid.uuid4().hex[:8]}@example.com"
    reg_res = client.post(
        "/api/auth/register",
        json={"email": unique_email, "password": "supersecurepassword123"},
    )
    assert reg_res.status_code == 201
    token = reg_res.get_json()["token"]

    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    data = res.get_json()
    assert "user" in data
    assert data["user"]["email"] == unique_email
    assert data["user"]["role"] == "VIEWER"


def test_privilege_escalation_viewer_blocked_from_admin(client, viewer_headers):
    """Users with VIEWER role must be blocked (403) from accessing admin routes."""
    res = client.post(
        "/api/systems/",
        headers=viewer_headers,
        json={"name": "Attacker System", "domain": "finance"},
    )
    assert res.status_code == 403
    data = res.get_json()
    assert "error" in data


def test_live_role_change_and_socket_origin_token_hardening(client, flask_app):
    """Demoting a user or bumping tokenVersion takes immediate effect on existing JWTs; sockets reject query-string tokens."""
    from bson import ObjectId
    from lib.mongodb import get_db
    from models import user as UserModel
    from services.socket_service import SOCKET_CORS_ORIGINS, handle_connect

    assert "*" not in SOCKET_CORS_ORIGINS

    email = f"live_role_{uuid.uuid4().hex[:6]}@example.com"
    reg = client.post("/api/auth/register", json={"email": email, "password": "supersecurepassword123"}).get_json()
    token = reg["token"]
    uid = reg["user"]["id"]

    # Initially VIEWER -> blocked from admin create system
    assert client.post("/api/systems/", headers={"Authorization": f"Bearer {token}"}, json={"name": "S", "domain": "finance"}).status_code == 403

    # Promote in DB -> existing token immediately reflects ADMIN on /api/auth/me without re-login
    UserModel.update_role(uid, "ADMIN")
    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.get_json()["user"]["role"] == "ADMIN"

    # Bump tokenVersion -> existing token is immediately revoked (401)
    get_db()["users"].update_one({"_id": ObjectId(uid)}, {"$inc": {"tokenVersion": 1}})
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401

    # Query-string token must never authenticate Socket.IO connect
    with flask_app.test_request_context("/?token=" + token):
        assert handle_connect(None) is False


def test_tenant_scoping_across_analytics_anomalies_health_and_chat(client):
    """Non-admin users are strictly scoped to their own decisions across analytics, anomalies, health, and chat."""
    from services.gemini_governance_agent import explain_decision_trace

    user_a = client.post(
        "/api/auth/register",
        json={"email": f"scope_a_{uuid.uuid4().hex[:6]}@example.com", "password": "supersecurepassword123"},
    ).get_json()
    user_b = client.post(
        "/api/auth/register",
        json={"email": f"scope_b_{uuid.uuid4().hex[:6]}@example.com", "password": "supersecurepassword123"},
    ).get_json()

    headers_a = {"Authorization": f"Bearer {user_a['token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['token']}"}

    sys_res = client.get("/api/systems/", headers=headers_a)
    finance_sys = next(s for s in sys_res.get_json()["data"] if s["domain"] == "finance")

    # User A creates a decision that flags a demographic disparity anomaly
    sim_a = client.post(
        "/api/decisions/simulate",
        headers=headers_a,
        json={"aiSystemId": finance_sys["id"], "inputData": {"age": 22, "credit_amount": 5000, "duration_months": 24}},
    )
    assert sim_a.status_code == 201
    dec_a_id = sim_a.get_json()["id"]

    # SEC-02: User B sees zero decisions / bias types when scoping to own records
    bias_b = client.get("/api/analytics/bias-types", headers=headers_b)
    assert bias_b.status_code == 200
    assert bias_b.get_json()["distribution"] == []

    # SEC-03: User B does not see User A's anomaly records
    anom_b = client.get("/api/anomalies", headers=headers_b)
    assert anom_b.status_code == 200
    assert all(a.get("decisionId") != dec_a_id for a in anom_b.get_json())

    # SEC-04: User B's system health excludes User A's decisions
    health_b = client.get(f"/api/systems/{finance_sys['id']}/health", headers=headers_b)
    assert health_b.status_code == 200
    assert health_b.get_json()["score"] == 0
    assert health_b.get_json()["metrics"] is None

    # SEC-01: User B cannot view User A's trace; explain_decision_trace enforces ownership & rejects empty ID
    assert client.get(f"/api/decisions/{dec_a_id}/trace", headers=headers_b).status_code == 403
    foreign_explain = explain_decision_trace(dec_a_id, user_id=user_b["user"]["id"], role="VIEWER")
    assert foreign_explain["verified"] is False
    assert "forbidden" in foreign_explain["explanation"].lower()
    empty_explain = explain_decision_trace("", user_id=user_b["user"]["id"], role="VIEWER")
    assert empty_explain["verified"] is False
    assert "decision id" in empty_explain["explanation"].lower() or "required" in empty_explain["explanation"].lower()

    # SEC-01: Chat tool scoping never leaks User A's decision ID to User B
    chat_b = client.post("/api/chat", headers=headers_b, json={"message": f"Inspect trace {dec_a_id}"})
    assert chat_b.status_code == 200
    assert dec_a_id not in chat_b.get_json()["response"]

    # SEC-09: Chat rejects messages over 2000 characters
    long_chat = client.post("/api/chat", headers=headers_b, json={"message": "x" * 2001})
    assert long_chat.status_code == 400
