from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_owned_entity
from app.database import get_db
from app.models.entity import LegalEntity
from app.schemas.report import (
    Modelo130Summary,
    Modelo303Summary,
    Modelo349Summary,
    Modelo390Summary,
)
from app.services.reports import (
    compute_modelo_130,
    compute_modelo_303,
    compute_modelo_349,
    compute_modelo_390,
)

router = APIRouter()


@router.get("/modelo-130", response_model=Modelo130Summary)
def get_modelo_130(
    year: int = Query(...),
    quarter: int = Query(..., ge=1, le=4),
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Modelo130Summary:
    return compute_modelo_130(db, entity.id, year, quarter)


@router.get("/modelo-303", response_model=Modelo303Summary)
def get_modelo_303(
    year: int = Query(...),
    quarter: int = Query(..., ge=1, le=4),
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Modelo303Summary:
    return compute_modelo_303(db, entity.id, year, quarter)


@router.get("/modelo-349", response_model=Modelo349Summary)
def get_modelo_349(
    year: int = Query(...),
    quarter: int = Query(..., ge=1, le=4),
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Modelo349Summary:
    return compute_modelo_349(db, entity.id, year, quarter)


@router.get("/modelo-390", response_model=Modelo390Summary)
def get_modelo_390(
    year: int = Query(...),
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Modelo390Summary:
    return compute_modelo_390(db, entity.id, year)
