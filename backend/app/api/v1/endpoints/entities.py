from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_owned_entity
from app.database import get_db
from app.models.entity import LegalEntity
from app.models.user import User
from app.schemas.entity import LegalEntityCreate, LegalEntityRead, LegalEntityUpdate

router = APIRouter()


@router.post("", response_model=LegalEntityRead, status_code=status.HTTP_201_CREATED)
def create_entity(
    payload: LegalEntityCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LegalEntity:
    entity = LegalEntity(owner_id=current_user.id, **payload.model_dump())
    db.add(entity)
    db.commit()
    db.refresh(entity)
    return entity


@router.get("", response_model=list[LegalEntityRead])
def list_entities(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[LegalEntity]:
    return list(db.scalars(select(LegalEntity).where(LegalEntity.owner_id == current_user.id)))


@router.get("/{entity_id}", response_model=LegalEntityRead)
def get_entity(entity: LegalEntity = Depends(get_owned_entity)) -> LegalEntity:
    return entity


@router.patch("/{entity_id}", response_model=LegalEntityRead)
def update_entity(
    payload: LegalEntityUpdate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> LegalEntity:
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(entity, field, value)
    db.commit()
    db.refresh(entity)
    return entity


@router.delete("/{entity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entity(entity: LegalEntity = Depends(get_owned_entity), db: Session = Depends(get_db)) -> None:
    db.delete(entity)
    db.commit()
