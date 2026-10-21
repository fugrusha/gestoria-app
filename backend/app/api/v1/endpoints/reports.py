from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_owned_entity
from app.database import get_db
from app.models.entity import LegalEntity
from app.schemas.report import Modelo130Summary, Modelo303Summary
from app.services.reports import compute_modelo_130, compute_modelo_303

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
