import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import ensure_contact_in_entity, get_owned_entity
from app.database import get_db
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
    expense = Expense(entity_id=entity.id, **payload.model_dump())
    db.add(expense)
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

    db.delete(expense)
    db.commit()
