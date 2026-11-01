import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import ensure_contact_in_entity, get_owned_entity
from app.core.eu import vat_matches_country
from app.database import get_db
from app.models.entity import LegalEntity
from app.models.income import Income
from app.schemas.income import IncomeCreate, IncomeRead, IncomeUpdate

router = APIRouter()


@router.post("", response_model=IncomeRead, status_code=status.HTTP_201_CREATED)
def create_income(
    payload: IncomeCreate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Income:
    ensure_contact_in_entity(db, entity, payload.contact_id)
    income = Income(entity_id=entity.id, **payload.model_dump())
    db.add(income)
    db.commit()
    db.refresh(income)
    return income


@router.get("", response_model=list[IncomeRead])
def list_incomes(entity: LegalEntity = Depends(get_owned_entity), db: Session = Depends(get_db)) -> list[Income]:
    return list(db.scalars(select(Income).where(Income.entity_id == entity.id).order_by(Income.issue_date)))


@router.get("/{income_id}", response_model=IncomeRead)
def get_income(
    income_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Income:
    income = db.get(Income, income_id)
    if income is None or income.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Income not found")
    return income


@router.patch("/{income_id}", response_model=IncomeRead)
def update_income(
    income_id: uuid.UUID,
    payload: IncomeUpdate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Income:
    income = db.get(Income, income_id)
    if income is None or income.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Income not found")

    changes = payload.model_dump(exclude_unset=True)
    ensure_contact_in_entity(db, entity, changes.get("contact_id"))
    # The prefix rule is judged on the values the income would have afterwards, which needs the
    # stored value of whichever of country and tax id the patch leaves out.
    if "client_country" in changes or "client_tax_id" in changes:
        country = changes.get("client_country", income.client_country)
        tax_id = changes.get("client_tax_id", income.client_tax_id)
        if not vat_matches_country(country, tax_id):
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "client_tax_id must start with the VAT prefix of client_country"
            )

    for field, value in changes.items():
        setattr(income, field, value)
    db.commit()
    db.refresh(income)
    return income


@router.delete("/{income_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_income(
    income_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> None:
    income = db.get(Income, income_id)
    if income is None or income.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Income not found")

    db.delete(income)
    db.commit()
