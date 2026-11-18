import re
import uuid
from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import ensure_contact_in_entity, get_owned_entity
from app.core.currencies import Currency, convert_to_euros
from app.core.eu import vat_matches_country
from app.database import get_db
from app.models.entity import LegalEntity
from app.models.income import Income
from app.schemas.income import IncomeCreate, IncomeRead, IncomeUpdate, NextInvoiceNumber
from app.services.invoice_pdf import render_invoice

router = APIRouter()

NUMBER_IN_USE = "Invoice number already in use"


def _ensure_number_free(db: Session, entity: LegalEntity, number: str, own_id: uuid.UUID | None = None) -> None:
    """The friendly 409; the unique constraint is the guarantee when two requests race."""
    query = select(Income.id).where(Income.entity_id == entity.id, Income.invoice_number == number)
    if own_id is not None:
        query = query.where(Income.id != own_id)
    if db.scalar(query.limit(1)) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, NUMBER_IN_USE)


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, NUMBER_IN_USE) from None


FOREIGN_FIELDS = ("original_amount", "exchange_rate", "exchange_rate_date", "exchange_rate_source")
# A patch of any of these on a foreign income moves the euro base; nothing else does.
BASE_INPUTS = frozenset({"currency", "original_amount", "exchange_rate"})


def _unprocessable(detail: str) -> HTTPException:
    return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail)


def _apply_currency_rules(income: Income, changes: dict) -> None:
    """Judge the currency rules on the values the income would have after the patch, as the create schema does, and
    edit `changes` to carry the derived base. Raises 422 before anything is set, so a refused patch changes nothing."""
    if "currency" in changes:
        changes["currency"] = Currency(changes["currency"]).value
    currency = changes.get("currency", income.currency)

    if currency == Currency.EUR:
        if any(changes.get(field) is not None for field in FOREIGN_FIELDS):
            raise _unprocessable("an income in EUR has no original amount, exchange rate, rate date or rate source")
        # Back to euro: the original side goes, the converted base stays unless the patch sends one.
        for field in FOREIGN_FIELDS:
            changes[field] = None
        return

    if changes.get("base_amount") is not None:
        raise _unprocessable(f"base_amount is derived for an income in {currency}, do not send it")
    merged = {field: changes.get(field, getattr(income, field)) for field in FOREIGN_FIELDS}
    if any(value is None for value in merged.values()):
        raise _unprocessable(
            f"an income in {currency} needs original_amount, exchange_rate, exchange_rate_date "
            "and exchange_rate_source"
        )
    if BASE_INPUTS & changes.keys():
        changes["base_amount"] = convert_to_euros(merged["original_amount"], merged["exchange_rate"])


@router.post("", response_model=IncomeRead, status_code=status.HTTP_201_CREATED)
def create_income(
    payload: IncomeCreate,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Income:
    ensure_contact_in_entity(db, entity, payload.contact_id)
    _ensure_number_free(db, entity, payload.invoice_number)
    values = payload.model_dump()
    values["currency"] = payload.currency.value
    if payload.currency is not Currency.EUR:
        values["base_amount"] = convert_to_euros(payload.original_amount, payload.exchange_rate)
    income = Income(entity_id=entity.id, **values)
    db.add(income)
    _commit(db)
    db.refresh(income)
    return income


@router.get("", response_model=list[IncomeRead])
def list_incomes(entity: LegalEntity = Depends(get_owned_entity), db: Session = Depends(get_db)) -> list[Income]:
    return list(db.scalars(select(Income).where(Income.entity_id == entity.id).order_by(Income.issue_date)))


@router.get("/next-number", response_model=NextInvoiceNumber)
def next_invoice_number(
    issue_date: date,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> NextInvoiceNumber:
    """YY plus the highest YYNNNN of that year plus one, or YY0001. Computed, never stored: a number typed by
    hand moves the sequence, a deleted highest number becomes suggestible again. Declared before /{income_id}."""
    prefix = f"{issue_date.year % 100:02d}"
    shape = re.compile(rf"{prefix}([0-9]{{4}})", re.ASCII)
    numbers = db.scalars(
        select(Income.invoice_number).where(Income.entity_id == entity.id, Income.invoice_number.like(f"{prefix}%"))
    )
    highest = max((int(m.group(1)) for n in numbers if (m := shape.fullmatch(n))), default=0)
    return NextInvoiceNumber(invoice_number=f"{prefix}{highest + 1:04d}")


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


@router.get("/{income_id}/pdf", response_class=Response, responses={200: {"content": {"application/pdf": {}}}})
def get_income_pdf(
    income_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Response:
    """The invoice as a PDF, rendered from the stored income and the entity's current details. Rendering changes
    nothing; downloading it does not issue the invoice."""
    income = db.get(Income, income_id)
    if income is None or income.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Income not found")

    filename = re.sub(r"[^A-Za-z0-9._-]+", "-", income.invoice_number).strip("-") or "invoice"
    return Response(
        render_invoice(income, entity),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="invoice-{filename}.pdf"'},
    )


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
    if "invoice_number" in changes:
        _ensure_number_free(db, entity, changes["invoice_number"], own_id=income.id)
    # The prefix rule is judged on the values the income would have afterwards, which needs the
    # stored value of whichever of country and tax id the patch leaves out.
    if "client_country" in changes or "client_tax_id" in changes:
        country = changes.get("client_country", income.client_country)
        tax_id = changes.get("client_tax_id", income.client_tax_id)
        if not vat_matches_country(country, tax_id):
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "client_tax_id must start with the VAT prefix of client_country"
            )

    if (BASE_INPUTS | {"base_amount", "exchange_rate_date", "exchange_rate_source"}) & changes.keys():
        _apply_currency_rules(income, changes)

    for field, value in changes.items():
        setattr(income, field, value)
    _commit(db)
    db.refresh(income)
    return income


@router.post("/{income_id}/issue", response_model=IncomeRead)
def issue_income(
    income_id: uuid.UUID,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Income:
    """Stamp the income as issued. The first stamp stays on a repeat and nothing clears it; it locks nothing and
    no report reads it."""
    income = db.get(Income, income_id)
    if income is None or income.entity_id != entity.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Income not found")

    if income.issued_at is None:
        income.issued_at = datetime.now(UTC)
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
