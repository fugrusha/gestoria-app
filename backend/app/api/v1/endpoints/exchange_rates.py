from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_rate_provider
from app.core.currencies import SUPPORTED_FOREIGN, convert_to_euros
from app.database import get_db
from app.schemas.exchange_rate import EuroConversion, RateLookup
from app.services.ecb_rates import (
    RateNotFound,
    RateProvider,
    RateProviderError,
    resolve_rate,
)

# Rates are public data shared by every user, so these routes need a signed-in user but no entity.
router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("", response_model=RateLookup)
def get_exchange_rate(
    currency: str,
    rate_date: Annotated[date, Query(alias="date")],
    db: Session = Depends(get_db),
    provider: RateProvider = Depends(get_rate_provider),
) -> RateLookup:
    """The ECB euro reference rate of a foreign currency on a date, or of the latest earlier day that has one."""
    if currency not in SUPPORTED_FOREIGN:
        supported = ", ".join(SUPPORTED_FOREIGN)
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"currency must be one of: {supported}")
    try:
        resolved = resolve_rate(db, provider, currency, rate_date)
    except RateNotFound:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No exchange rate was found for that date") from None
    except RateProviderError:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "The exchange rate could not be fetched from the ECB") from None
    return RateLookup(
        currency=resolved.currency,
        requested_date=resolved.requested_date,
        rate_date=resolved.rate_date,
        rate=resolved.rate,
        source=resolved.source,
    )


@router.get("/convert", response_model=EuroConversion)
def convert_amount(
    amount: Annotated[Decimal, Query(max_digits=12, decimal_places=2)],
    rate: Annotated[Decimal, Query(gt=0, max_digits=18, decimal_places=8)],
) -> EuroConversion:
    """The euro figure of an amount at a rate, by the function that sets an income's base, so the form's preview and
    the saved value cannot differ."""
    return EuroConversion(base_amount=convert_to_euros(amount, rate))
