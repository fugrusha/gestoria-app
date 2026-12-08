import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.schemas.auth import VerifiedGoogleIdentity
from app.services.google_identity import get_google_identity_verifier


class FakeGoogleVerifier:
    def verify(self, credential: str, audience: str) -> VerifiedGoogleIdentity:
        if credential == "invalid":
            raise ValueError("invalid")
        sub = "stable-google-sub" if credential in {"person@example.com", "new@example.com"} else f"sub:{credential}"
        return VerifiedGoogleIdentity(
            sub=sub, email=credential, email_verified=credential != "unverified@example.com", name="Test User"
        )


engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


@pytest.fixture(autouse=True)
def _setup_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client():
    original_settings = (
        settings.google_client_id,
        settings.secret_key,
        settings.google_allowed_emails,
    )
    settings.google_client_id = "test-client-id"
    settings.secret_key = "test-app-secret"
    settings.google_allowed_emails = [
        "freelancer@example.com",
        "owner@example.com",
        "other@example.com",
        "intruder@example.com",
        "new@example.com",
        "different@example.com",
    ]

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_google_identity_verifier] = FakeGoogleVerifier
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
        (
            settings.google_client_id,
            settings.secret_key,
            settings.google_allowed_emails,
        ) = original_settings
