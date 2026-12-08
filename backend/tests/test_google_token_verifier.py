from datetime import datetime, timedelta, timezone
import time

import pytest
from google.auth.exceptions import GoogleAuthError
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from jose import jwt

from app.services import google_identity
from app.services.google_identity import GoogleTokenVerifier

AUDIENCE = "test-google-client.apps.googleusercontent.com"
ISSUER = "https://accounts.google.com"
KID = "offline-google-test-key"


@pytest.fixture
def signed_id_tokens(monkeypatch):
    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    now = int(time.time())
    subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "offline test signer")])
    certificate = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(subject)
        .public_key(signing_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(datetime.now(timezone.utc) - timedelta(minutes=1))
        .not_valid_after(datetime.now(timezone.utc) + timedelta(days=1))
        .sign(signing_key, hashes.SHA256())
    )
    cert_pem = certificate.public_bytes(serialization.Encoding.PEM).decode()
    private_pem = signing_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    wrong_private_pem = other_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )
    calls = []

    def offline_google_certs(request, certs_url):
        calls.append(certs_url)
        return {KID: cert_pem}

    monkeypatch.setattr(google_identity.id_token, "_fetch_certs", offline_google_certs)

    def token(**overrides):
        claims = {
            "iss": ISSUER,
            "aud": AUDIENCE,
            "sub": "google-user-123",
            "email": "verified@example.com",
            "email_verified": True,
            "iat": now,
            "exp": now + 300,
        }
        claims.update(overrides)
        return jwt.encode(claims, private_pem, algorithm="RS256", headers={"kid": KID})

    def bad_signature_token():
        return jwt.encode(
            {
                "iss": ISSUER,
                "aud": AUDIENCE,
                "sub": "google-user-123",
                "email": "verified@example.com",
                "email_verified": True,
                "iat": now,
                "exp": now + 300,
            },
            wrong_private_pem,
            algorithm="RS256",
            headers={"kid": KID},
        )

    return token, bad_signature_token, calls


def test_google_token_verifier_accepts_valid_signed_token_and_fetches_no_network(signed_id_tokens):
    token, _, calls = signed_id_tokens

    identity = GoogleTokenVerifier().verify(token(), AUDIENCE)

    assert identity.sub == "google-user-123"
    assert identity.email == "verified@example.com"
    assert identity.email_verified is True
    assert calls == ["https://www.googleapis.com/oauth2/v1/certs"]


@pytest.mark.parametrize(
    "token_case",
    [
        "bad_signature",
        "wrong_issuer",
        "wrong_audience",
        "expired",
    ],
)
def test_google_token_verifier_rejects_invalid_claims_and_signature_offline(
    signed_id_tokens, token_case
):
    token, bad_signature_token, calls = signed_id_tokens
    invalid_tokens = {
        "bad_signature": bad_signature_token(),
        "wrong_issuer": token(iss="https://attacker.example"),
        "wrong_audience": token(aud="different-client.apps.googleusercontent.com"),
        "expired": token(exp=int(time.time()) - 60),
    }

    with pytest.raises(GoogleAuthError):
        GoogleTokenVerifier().verify(invalid_tokens[token_case], AUDIENCE)

    assert len(calls) == 1
