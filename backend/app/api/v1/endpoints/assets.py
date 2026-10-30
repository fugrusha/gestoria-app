import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_owned_entity
from app.database import get_db
from app.models.asset import Asset
from app.models.entity import LegalEntity
from app.schemas.asset import AssetCreate, AssetRead, AssetUpdate

router = APIRouter()


@router.post("", response_model=AssetRead, status_code=status.HTTP_201_CREATED)
def create_asset(
    payload: AssetCreate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Asset:
    asset = Asset(entity_id=entity.id, **payload.model_dump())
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
    # The cost/amortization ordering is judged on the values the asset would have afterwards,
    # which needs the stored value of whichever of the two the patch leaves out.
    if "acquisition_cost" in changes or "annual_amortization_amount" in changes:
        cost = changes.get("acquisition_cost", asset.acquisition_cost)
        amortization = changes.get("annual_amortization_amount", asset.annual_amortization_amount)
        if amortization > cost:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "annual_amortization_amount cannot exceed acquisition_cost"
            )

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
