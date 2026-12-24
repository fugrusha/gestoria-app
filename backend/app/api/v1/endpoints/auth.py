from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import create_access_token
from app.database import get_db
from app.models.user import User
from app.schemas.auth import (
    AuthConfigResponse,
    GoogleSignInRequest,
    GoogleSignInResponse,
)
from app.services.google_identity import (
    GoogleIdentityVerifier,
    get_google_identity_verifier,
)

router = APIRouter()

def _normalise_email(email: str) -> str:
    return email.strip().casefold()


@router.get("/config", response_model=AuthConfigResponse)
def auth_config() -> AuthConfigResponse:
    return AuthConfigResponse(google_client_id=settings.google_client_id)


@router.post("/google", response_model=GoogleSignInResponse)
def google_sign_in(
    payload: GoogleSignInRequest,
    db: Session = Depends(get_db),
    verifier: GoogleIdentityVerifier = Depends(get_google_identity_verifier),
) -> GoogleSignInResponse:
    if not settings.google_client_id:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Google sign-in is not configured")
    try:
        identity = verifier.verify(payload.credential, settings.google_client_id)
    except Exception as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid Google credential") from exc

    email = _normalise_email(str(identity.email))
    allowed = {_normalise_email(address) for address in settings.google_allowed_emails}
    if not identity.email_verified or not email or email not in allowed or not identity.sub:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is not approved")

    user = db.scalar(select(User).where(User.google_sub == identity.sub))
    if user is not None:
        if not user.is_active:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is not approved")
        collision = db.scalar(select(User).where(User.email == email, User.id != user.id))
        if collision is not None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is not approved")
        user.email = email
        if identity.name:
            user.full_name = identity.name
    else:
        if db.scalar(select(User).where(User.email == email)) is not None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is not approved")
        user = User(email=email, google_sub=identity.sub, full_name=identity.name)
        db.add(user)
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        # A concurrent first sign-in may have won either the subject or email constraint.
        winner = db.scalar(select(User).where(User.google_sub == identity.sub))
        if winner is not None and winner.is_active and winner.email == email:
            user = winner
        else:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is not approved") from exc
    return GoogleSignInResponse(access_token=create_access_token(str(user.id)))
