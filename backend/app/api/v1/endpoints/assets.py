import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import (
    ensure_asset_cost_valid,
    ensure_expense_can_have_asset,
    ensure_expense_in_entity,
    get_owned_entity,
)
from app.database import get_db
from app.models.asset import Asset
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.schemas.asset import AssetCreate, AssetRead, AssetUpdate

router = APIRouter()


def _linkable_expense(db: Session, entity: LegalEntity, expense_id: uuid.UUID, asset: Asset | None = None) -> Expense:
    """The gasto an asset is to be linked to: of this entity, eligible, and not already some other asset's."""
    expense = ensure_expense_in_entity(db, entity, expense_id)
    ensure_expense_can_have_asset(expense.category, expense.operation_type, expense.deductible_percentage)
    if expense.asset is not None and expense.asset is not asset:
        raise HTTPException(status.HTTP_409_CONFLICT, "That gasto already has an asset")
    return expense


@router.post("", response_model=AssetRead, status_code=status.HTTP_201_CREATED)
def create_asset(
    payload: AssetCreate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Asset:
    values = payload.model_dump()
    if payload.expense_id is not None:
        expense = _linkable_expense(db, entity, payload.expense_id)
        if payload.acquisition_cost is not None and payload.acquisition_cost != expense.base_amount:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "acquisition_cost must equal the base of the linked gasto"
            )
        values["acquisition_cost"] = expense.base_amount
        ensure_asset_cost_valid(expense.base_amount, payload.annual_amortization_amount)
    asset = Asset(entity_id=entity.id, **values)
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


@router.get("", response_model=list[AssetRead])
def list_assets(entity: LegalEntity = Depends(get_owned_entity), db: Session = Depends(get_db)) -> list[Asset]:
    return list(db.scalars(select(Asset).where(Asset.entity_id == entity.id).order_by(Asset.acquisition_date)))


@router.get("/{asset_id}", response_model=AssetRead)
def get_asset(
    asset_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Asset:
    asset = db.get(Asset, asset_id)
    if asset is None or asset.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Asset not found")
    return asset


@router.patch("/{asset_id}", response_model=AssetRead)
def update_asset(
    asset_id: uuid.UUID,
    payload: AssetUpdate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Asset:
    asset = db.get(Asset, asset_id)
    if asset is None or asset.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Asset not found")

    changes = payload.model_dump(exclude_unset=True)

    # The link after the request, and with it where the cost comes from: a linked asset's cost is its gasto's base.
    expense_id = changes["expense_id"] if "expense_id" in changes else asset.expense_id
    if expense_id is not None:
        expense = _linkable_expense(db, entity, expense_id, asset)
        if "acquisition_cost" in changes and changes["acquisition_cost"] != expense.base_amount:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "acquisition_cost must equal the base of the linked gasto"
            )
        changes["acquisition_cost"] = expense.base_amount

    # The cost/amortization ordering is judged on the values the asset would have afterwards,
    # which needs the stored value of whichever of the two the patch leaves out.
    if "acquisition_cost" in changes or "annual_amortization_amount" in changes:
        cost = changes.get("acquisition_cost", asset.acquisition_cost)
        amortization = changes.get("annual_amortization_amount", asset.annual_amortization_amount)
        ensure_asset_cost_valid(cost, amortization)

    for field, value in changes.items():
        setattr(asset, field, value)
    db.commit()
    db.refresh(asset)
    return asset


@router.delete("/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_asset(
    asset_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> None:
    asset = db.get(Asset, asset_id)
    if asset is None or asset.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Asset not found")

    db.delete(asset)
    db.commit()
