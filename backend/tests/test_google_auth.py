import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from jose import jwt

from app.api.v1.endpoints.auth import google_sign_in
from app.config import settings
from app.core.security import decode_access_token
from app.main import app
from app.models.user import User
from app.schemas.auth import GoogleSignInRequest, VerifiedGoogleIdentity
from app.services.google_identity import get_google_identity_verifier
from tests.conftest import FakeGoogleVerifier, TestingSessionLocal
from tests.helpers import auth_headers


def _sign_in(client, credential="person@example.com"):
    return client.post("/api/v1/auth/google", json={"credential": credential})


def test_config_endpoint_and_successful_repeat_sign_in(client):
    settings.google_allowed_emails = [" PERSON@example.com "]
    assert client.get("/api/v1/auth/config").json() == {"google_client_id": "test-client-id"}
    first = _sign_in(client)
    user_id = client.post(
        "/api/v1/entities",
        json={"name": "Mi actividad", "nif": "12345678Z"},
        headers={"Authorization": f"Bearer {first.json()['access_token']}"},
    ).json()["id"]
    second = _sign_in(client)
    assert first.status_code == second.status_code == 200
    assert first.json()["token_type"] == "bearer"
    first_subject = decode_access_token(first.json()["access_token"])
    second_subject = decode_access_token(second.json()["access_token"])
    assert first_subject == second_subject
    assert client.get(
        "/api/v1/entities", headers={"Authorization": f"Bearer {second.json()['access_token']}"}
    ).json()[0]["id"] == user_id
    with TestingSessionLocal() as db:
        rows = list(db.scalars(select(User)))
        assert len(rows) == 1
        assert str(rows[0].id) == first_subject
        assert rows[0].email == "person@example.com"
        assert rows[0].google_sub == "stable-google-sub"


def test_concurrent_insert_integrity_race_returns_committed_winner(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "test-client-id")
    monkeypatch.setattr(settings, "google_allowed_emails", ["race@example.com"])
    winner = User(id=uuid.uuid4(), email="race@example.com", google_sub="race-sub", is_active=True)

    class RacingSession:
        def __init__(self):
            self.scalar_calls = 0

        def scalar(self, query):
            self.scalar_calls += 1
            return None if self.scalar_calls <= 2 else winner

        def add(self, user):
            pass

        def commit(self):
            raise IntegrityError("insert", {}, RuntimeError("unique constraint"))

        def rollback(self):
            pass

        def refresh(self, user):
            pass

    class Verifier:
        def verify(self, credential, audience):
            return VerifiedGoogleIdentity(
                sub="race-sub", email="race@example.com", email_verified=True
            )

    response = google_sign_in(
        GoogleSignInRequest(credential="race"),
        db=RacingSession(),
        verifier=Verifier(),
    )
    assert response.token_type == "bearer"


def test_missing_or_empty_allowlist_denies_without_creating_user(client):
    settings.google_allowed_emails = []
    assert _sign_in(client).status_code == 403
    with TestingSessionLocal() as db:
        assert db.scalar(select(User)) is None


def test_nonempty_allowlist_still_rejects_an_unlisted_verified_email(client):
    settings.google_allowed_emails = ["approved@example.com"]
    assert _sign_in(client, "person@example.com").status_code == 403
    with TestingSessionLocal() as db:
        assert db.scalar(select(User)) is None


def test_missing_google_client_id_returns_503_without_creating_user(client):
    settings.google_client_id = ""
    assert _sign_in(client).status_code == 503
    with TestingSessionLocal() as db:
        assert db.scalar(select(User)) is None


def test_invalid_credential_is_rejected(client):
    assert _sign_in(client, "invalid").status_code == 401


def test_unverified_email_and_email_collision_are_denied(client):
    settings.google_allowed_emails = ["unverified@example.com", "person@example.com"]
    assert _sign_in(client, "unverified@example.com").status_code == 403
    with TestingSessionLocal() as db:
        db.add(User(email="person@example.com", google_sub="different-google-sub"))
        db.commit()
    assert _sign_in(client, "person@example.com").status_code == 403
    with TestingSessionLocal() as db:
        assert len(list(db.scalars(select(User)))) == 1


def test_inactive_bound_user_cannot_sign_in(client):
    headers = auth_headers(client, "person@example.com")
    assert client.get("/api/v1/entities", headers=headers).status_code == 200
    with TestingSessionLocal() as db:
        user = db.scalar(select(User))
        user.is_active = False
        db.commit()
    assert client.get("/api/v1/entities", headers=headers).status_code == 401
    assert _sign_in(client).status_code == 403


def test_bound_subject_cannot_move_to_another_users_existing_email(client):
    settings.google_allowed_emails = ["person@example.com", "owner@example.com"]
    assert _sign_in(client, "person@example.com").status_code == 200
    assert _sign_in(client, "owner@example.com").status_code == 200

    class ChangedEmailVerifier:
        def verify(self, credential, audience):
            return VerifiedGoogleIdentity(
                sub="stable-google-sub",
                email="owner@example.com",
                email_verified=True,
                name="Test User",
            )

    app.dependency_overrides[get_google_identity_verifier] = ChangedEmailVerifier
    try:
        response = client.post("/api/v1/auth/google", json={"credential": "changed-email"})
    finally:
        app.dependency_overrides[get_google_identity_verifier] = FakeGoogleVerifier
    assert response.status_code == 403
    with TestingSessionLocal() as db:
        rows = list(db.scalars(select(User).order_by(User.email)))
        assert [(row.email, row.google_sub) for row in rows] == [
            ("owner@example.com", "sub:owner@example.com"),
            ("person@example.com", "stable-google-sub"),
        ]


def test_expired_and_tampered_application_jwts_are_rejected(client):
    auth = auth_headers(client, "person@example.com")
    subject = decode_access_token(auth["Authorization"].removeprefix("Bearer "))
    now = datetime.now(timezone.utc)
    expired = jwt.encode(
        {"sub": subject, "exp": now - timedelta(seconds=1)},
        settings.secret_key,
        algorithm="HS256",
    )
    tampered = jwt.encode(
        {"sub": subject, "exp": now + timedelta(minutes=5)},
        settings.secret_key,
        algorithm="HS256",
    )
    segments = tampered.split(".")
    signature = segments[2]
    segments[2] = ("a" if signature[0] != "a" else "b") + signature[1:]
    tampered = ".".join(segments)
    for token in (expired, tampered):
        response = client.get("/api/v1/entities", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 401


def test_changed_email_updates_user_without_changing_local_identity(client):
    headers = auth_headers(client, "person@example.com")
    del headers
    settings.google_allowed_emails = ["new@example.com"]
    response = _sign_in(client, "new@example.com")
    assert response.status_code == 200
    with TestingSessionLocal() as db:
        user = db.scalar(select(User))
        assert user.email == "new@example.com"
