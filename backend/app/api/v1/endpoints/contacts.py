import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.deps import get_owned_entity
from app.core.eu import vat_matches_country
from app.database import get_db
from app.models.contact import Contact
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.models.income import Income
from app.schemas.contact import ContactCreate, ContactRead, ContactUpdate

router = APIRouter()


def _get_contact(db: Session, entity: LegalEntity, contact_id: uuid.UUID) -> Contact:
    contact = db.get(Contact, contact_id)
    if contact is None or contact.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Contact not found")
    return contact


@router.post("", response_model=ContactRead, status_code=status.HTTP_201_CREATED)
def create_contact(
    payload: ContactCreate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Contact:
    contact = Contact(entity_id=entity.id, **payload.model_dump())
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


@router.get("", response_model=list[ContactRead])
def list_contacts(entity: LegalEntity = Depends(get_owned_entity), db: Session = Depends(get_db)) -> list[Contact]:
    return list(db.scalars(select(Contact).where(Contact.entity_id == entity.id).order_by(Contact.name)))


@router.get("/{contact_id}", response_model=ContactRead)
def get_contact(
    contact_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Contact:
    return _get_contact(db, entity, contact_id)


@router.patch("/{contact_id}", response_model=ContactRead)
def update_contact(
    contact_id: uuid.UUID,
    payload: ContactUpdate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Contact:
    contact = _get_contact(db, entity, contact_id)

    changes = payload.model_dump(exclude_unset=True)
    # The prefix rule is judged on the values the contact would have afterwards, which needs the
    # stored value of whichever of country and tax id the patch leaves out.
    if "country" in changes or "tax_id" in changes:
        country = changes.get("country", contact.country)
        tax_id = changes.get("tax_id", contact.tax_id)
        if not vat_matches_country(country, tax_id):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "tax_id must start with the VAT prefix of country")

    for field, value in changes.items():
        setattr(contact, field, value)
    db.commit()
    db.refresh(contact)
    return contact


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(
    contact_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> None:
    contact = _get_contact(db, entity, contact_id)

    # Linked entries keep every value and lose only the pointer. The foreign key also says SET NULL,
    # but clearing it here keeps the behaviour the same on engines that do not enforce foreign keys.
    for model in (Income, Expense):
        db.execute(update(model).where(model.contact_id == contact.id).values(contact_id=None))
    db.delete(contact)
    db.commit()
