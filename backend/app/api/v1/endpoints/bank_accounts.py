import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_owned_entity
from app.core.iban import is_valid_iban
from app.database import get_db
from app.models.bank_account import BankAccount
from app.models.entity import LegalEntity
from app.schemas.bank_account import (
    BankAccountCreate,
    BankAccountRead,
    BankAccountUpdate,
)

router = APIRouter()

IBAN_IN_USE = "Bank account already exists for this IBAN"


def _get_account(db: Session, entity: LegalEntity, account_id: uuid.UUID) -> BankAccount:
    account = db.get(BankAccount, account_id)
    if account is None or account.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bank account not found")
    return account


def _ensure_iban_free(db: Session, entity: LegalEntity, iban: str, own_id: uuid.UUID | None = None) -> None:
    """The friendly 409; the unique constraint is the guarantee when two requests race."""
    query = select(BankAccount.id).where(BankAccount.entity_id == entity.id, BankAccount.iban == iban)
    if own_id is not None:
        query = query.where(BankAccount.id != own_id)
    if db.scalar(query.limit(1)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, IBAN_IN_USE)


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, IBAN_IN_USE) from None


@router.post("", response_model=BankAccountRead, status_code=status.HTTP_201_CREATED)
def create_bank_account(
    payload: BankAccountCreate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> BankAccount:
    _ensure_iban_free(db, entity, payload.iban)
    account = BankAccount(entity_id=entity.id, **payload.model_dump())
    db.add(account)
    _commit(db)
    db.refresh(account)
    return account


@router.get("", response_model=list[BankAccountRead])
def list_bank_accounts(
    entity: LegalEntity = Depends(get_owned_entity), db: Session = Depends(get_db)
) -> list[BankAccount]:
    """Labelled accounts first, alphabetically, then the unlabelled by IBAN. Not by creation time, which cannot
    give a stable order and is no use to the dropdown that lists them."""
    return list(
        db.scalars(
            select(BankAccount)
            .where(BankAccount.entity_id == entity.id)
            .order_by(BankAccount.label.is_(None), func.lower(BankAccount.label), BankAccount.iban)
        )
    )


@router.get("/{account_id}", response_model=BankAccountRead)
def get_bank_account(
    account_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> BankAccount:
    return _get_account(db, entity, account_id)


@router.patch("/{account_id}", response_model=BankAccountRead)
def update_bank_account(
    account_id: uuid.UUID,
    payload: BankAccountUpdate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> BankAccount:
    account = _get_account(db, entity, account_id)

    changes = payload.model_dump(exclude_unset=True)
    # An IBAN carried over from the entity's old free-text field may fail the checksum; it keeps working as long as
    # it is not changed, so only a different IBAN is checked (and compared with the entity's other accounts).
    if "iban" in changes and changes["iban"] != account.iban:
        if not is_valid_iban(changes["iban"]):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "iban is not a valid IBAN")
        _ensure_iban_free(db, entity, changes["iban"], own_id=account.id)

    for field, value in changes.items():
        setattr(account, field, value)
    _commit(db)
    db.refresh(account)
    return account


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_bank_account(
    account_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> None:
    # Incomes hold their own copy of the IBAN and no pointer, so there is nothing else to touch.
    db.delete(_get_account(db, entity, account_id))
    db.commit()
