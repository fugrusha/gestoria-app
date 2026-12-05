"""Turns the amounts a document prints into draft fields with their states, for every recognizer.

The printed figures win: nothing is derived from the total and nothing is corrected. A recognizer reads the labelled
numbers (`read_amount`) and hands them here, so the consistency check, the currency rules and the warning texts are
the same for all of them."""

from decimal import Decimal

from app.core.currencies import Currency
from app.core.expense_pdf import DraftFieldState, DraftWarningCode
from app.services.expense_pdf.model import FieldValue, ParsedWarning
from app.services.expense_pdf.parsing import AmountReading, check_totals


def amount_field_name(currency: Currency) -> str:
    """A euro invoice fills `base_amount`; a foreign one `original_amount` (the pre-tax base) and no euro figure."""
    return "base_amount" if currency is Currency.EUR else "original_amount"


def amount_fields(
    currency_code: str | None,
    base: AmountReading | None,
    iva_rate: Decimal | None,
    iva_amount: AmountReading | None,
    total: AmountReading | None,
) -> tuple[dict[str, FieldValue], list[ParsedWarning]]:
    """The currency, amount, IVA rate fields and warnings for what a document printed.

    `currency_code` is the ISO code read next to the amounts (None when none was seen: the amounts then have no
    field to go to and stay missing). The base is read only together with the IVA amount and the total, because
    only that triple can be checked; a lone total yields `total_only` and no base."""
    values: dict[str, FieldValue] = {}
    warnings: list[ParsedWarning] = []
    if iva_rate is not None:
        values["iva_rate"] = FieldValue(iva_rate)
    if currency_code is None:
        return values, warnings

    try:
        currency = Currency(currency_code)
    except ValueError:
        values["currency"] = FieldValue(None, DraftFieldState.MISSING, DraftWarningCode.UNSUPPORTED_CURRENCY)
        # `OTHER` is the generic reader's marker for a currency it saw by name only, not an ISO code.
        message = (
            "The document's currency is not supported; no amount was read."
            if currency_code == "OTHER"
            else f"The document is in {currency_code}, which is not supported; no amount was read."
        )
        warnings.append(
            ParsedWarning(
                DraftWarningCode.UNSUPPORTED_CURRENCY,
                message,
                ("currency",),
            )
        )
        return values, warnings

    values["currency"] = FieldValue(currency)
    field = amount_field_name(currency)

    if base is not None and iva_amount is not None and total is not None:
        values[field] = FieldValue(base.value)
        marked = [field] + (["iva_rate"] if iva_rate is not None else [])
        if not check_totals(base.value, iva_amount.value, total.value):
            warnings.append(
                ParsedWarning(
                    DraftWarningCode.AMOUNTS_DO_NOT_ADD_UP,
                    f"The base {base.value} plus the IVA {iva_amount.value} does not match the printed total "
                    f"{total.value} {currency.value}; the amounts are shown as printed.",
                    tuple(marked),
                    total.value,
                    currency.value,
                )
            )
            for name in marked:
                values[name] = FieldValue(values[name].value, DraftFieldState.WARNING, DraftWarningCode.AMOUNTS_DO_NOT_ADD_UP)
        elif any(r.ambiguous for r in (base, iva_amount, total)):
            warnings.append(
                ParsedWarning(
                    DraftWarningCode.AMBIGUOUS_AMOUNT,
                    "An amount was printed with one separator and three digits after it (like 1,234) and was read "
                    "as thousands; check it.",
                    (field,),
                )
            )
            values[field] = FieldValue(base.value, DraftFieldState.WARNING, DraftWarningCode.AMBIGUOUS_AMOUNT)
    elif total is not None:
        values[field] = FieldValue(None, DraftFieldState.MISSING, DraftWarningCode.TOTAL_ONLY)
        warnings.append(
            ParsedWarning(
                DraftWarningCode.TOTAL_ONLY,
                f"Only a total of {total.value} {currency.value} is printed, with no base or IVA split; "
                "the base was not derived from it.",
                (field,),
                total.value,
                currency.value,
            )
        )
    return values, warnings
