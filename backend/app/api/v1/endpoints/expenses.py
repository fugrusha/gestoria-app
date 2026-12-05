import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import (
    ensure_asset_cost_valid,
    ensure_contact_in_entity,
    ensure_expense_can_have_asset,
    get_owned_entity,
)
from app.core.currencies import Currency, apply_currency_patch, convert_to_euros
from app.core.eu import vat_matches_country
from app.database import get_db
from app.models.asset import Asset
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.schemas.expense import ExpenseCreate, ExpenseRead, ExpenseUpdate

router = APIRouter()


@router.post("", response_model=ExpenseRead, status_code=status.HTTP_201_CREATED)
def create_expense(
    payload: ExpenseCreate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Expense:
    ensure_contact_in_entity(db, entity, payload.contact_id)
    values = payload.model_dump(exclude={"asset"})
    values["currency"] = payload.currency.value
    if payload.currency is not Currency.EUR:
        values["base_amount"] = convert_to_euros(payload.original_amount, payload.exchange_rate)
    if payload.asset is not None:
        # Both rows are validated before either is added, so a rejection stores neither.
        ensure_expense_can_have_asset(payload.category, payload.operation_type, payload.deductible_percentage)
        ensure_asset_cost_valid(values["base_amount"], payload.asset.annual_amortization_amount)
    expense = Expense(entity_id=entity.id, **values)
    db.add(expense)
    if payload.asset is not None:
        db.add(
            Asset(
                entity_id=entity.id,
                expense=expense,
                description=payload.asset.description or expense.description or expense.provider_name,
                acquisition_date=payload.asset.acquisition_date or expense.expense_date,
                acquisition_cost=expense.base_amount,
                annual_amortization_amount=payload.asset.annual_amortization_amount,
                amortization_method=payload.asset.amortization_method,
            )
        )
    db.commit()
    db.refresh(expense)
    return expense


@router.get("", response_model=list[ExpenseRead])
def list_expenses(entity: LegalEntity = Depends(get_owned_entity), db: Session = Depends(get_db)) -> list[Expense]:
    return list(db.scalars(select(Expense).where(Expense.entity_id == entity.id).order_by(Expense.expense_date)))


@router.get("/{expense_id}", response_model=ExpenseRead)
def get_expense(
    expense_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Expense:
    expense = db.get(Expense, expense_id)
    if expense is None or expense.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found")
    return expense


@router.patch("/{expense_id}", response_model=ExpenseRead)
def update_expense(
    expense_id: uuid.UUID,
    payload: ExpenseUpdate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Expense:
    expense = db.get(Expense, expense_id)
    if expense is None or expense.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found")

    changes = payload.model_dump(exclude_unset=True)
    ensure_contact_in_entity(db, entity, changes.get("contact_id"))
    # The prefix rule is judged on the values the gasto would have afterwards, which needs the
    # stored value of whichever of country and tax id the patch leaves out.
    if "provider_country" in changes or "provider_tax_id" in changes:
        country = changes.get("provider_country", expense.provider_country)
        tax_id = changes.get("provider_tax_id", expense.provider_tax_id)
        if not vat_matches_country(country, tax_id):
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "provider_tax_id must start with the VAT prefix of provider_country"
            )

    try:
        apply_currency_patch(expense, changes, resource="expense")
    except ValueError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from None

    asset = expense.asset
    if asset is not None:
        # The gasto must still qualify afterwards, and its base is the asset's cost.
        ensure_expense_can_have_asset(
            changes.get("category", expense.category),
            changes.get("operation_type", expense.operation_type),
            changes.get("deductible_percentage", expense.deductible_percentage),
        )
        if "base_amount" in changes:
            ensure_asset_cost_valid(changes["base_amount"], asset.annual_amortization_amount)
            asset.acquisition_cost = changes["base_amount"]

    for field, value in changes.items():
        setattr(expense, field, value)
    db.commit()
    db.refresh(expense)
    return expense


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense(
    expense_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> None:
    expense = db.get(Expense, expense_id)
    if expense is None or expense.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found")
    if expense.asset is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Delete the asset of this gasto first")

    db.delete(expense)
    db.commit()
