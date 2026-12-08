from typing import Protocol

from google.auth.transport import requests
from google.oauth2 import id_token

from app.config import settings
from app.schemas.auth import VerifiedGoogleIdentity


class GoogleIdentityVerifier(Protocol):
    def verify(self, credential: str, audience: str) -> VerifiedGoogleIdentity: ...


class GoogleTokenVerifier:
    """Verify Google's signed OIDC ID token using Google's rotating signing keys."""

    def verify(self, credential: str, audience: str) -> VerifiedGoogleIdentity:
        claims = id_token.verify_oauth2_token(credential, requests.Request(), audience=audience)
        return VerifiedGoogleIdentity.model_validate(claims)


def get_google_identity_verifier() -> GoogleIdentityVerifier:
    return GoogleTokenVerifier()
