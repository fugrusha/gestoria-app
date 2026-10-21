import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.database import get_db
from app.models.entity import LegalEntity
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    user_id = decode_access_token(token)
    if user_id is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")

    user = db.get(User, uuid.UUID(user_id))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")

    return user


def get_owned_entity(
    entity_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LegalEntity:
    """Single chokepoint for multi-tenant isolation: every entity-scoped
    route depends on this, and a mismatched owner 404s rather than 403s, so
    a user can't even confirm another tenant's entity exists."""

    entity = db.get(LegalEntity, entity_id)
    if entity is None or entity.owner_id != current_user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Legal entity not found")

    return entity
