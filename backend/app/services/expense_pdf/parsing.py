"""Parsing primitives on strings and decimals: amounts, dates, tax ids and the totals check.

Rules are `openspec/changes/add-expense-pdf-import/design.md`, decision 6 and 7. Anything not read with certainty
comes back as `None`, never as a guess."""

import re
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from app.core.eu import EU_VAT_PREFIX, normalise_vat
from app.core.money import money

TOTALS_TOLERANCE = Decimal("0.02")

_CURRENCY_NOISE = re.compile(r"US\$|[€$£¥]|\b[A-Z]{3}\b")
_AMOUNT_CHARS = re.compile(r"[\d.,\s  ]+")
_SPACES = re.compile(r"[\s  ]")
_THOUSANDS_SEPARATORS = re.compile(r"[.,\s  ]")


@dataclass(frozen=True)
class AmountReading:
    value: Decimal
    # One separator followed by three digits (`1,234`): read as thousands, but a printed `1.234` could be a decimal.
    ambiguous: bool = False


def _grouped(int_part: str) -> str | None:
    """The digits of an integer part written with thousands separators, or None when the groups are not 1-3 digits
    followed by groups of exactly 3."""
    groups = [g for g in _THOUSANDS_SEPARATORS.split(int_part)]
    if not all(g.isdigit() for g in groups):
        return None
    if len(groups) > 1 and (len(groups[0]) > 3 or any(len(g) != 3 for g in groups[1:])):
        return None
    return "".join(groups)


MAX_INTEGER_DIGITS = 10  # the ledger columns are Numeric(12,2)
_MAX_AMOUNT_TEXT = 60

_BLANK_RUN = re.compile(r"[ \t  ]{5,}")
_BLANK_LINES = re.compile(r"\n(?:[ \t]*\n){3,}")


def cap_runs(text: str) -> str:
    """Bound the runs a hostile document can make arbitrarily long: five or more blanks (spaces, tabs, no-break
    spaces) become four, and more than two blank lines in a row become two. Every layout's labels need at most two
    or three blanks, so nothing legitimate changes, and no pattern ever scans a 100,000-character run of blanks."""
    return _BLANK_LINES.sub("\n\n\n", _BLANK_RUN.sub("    ", text))


def read_amount(text: str) -> AmountReading | None:
    """An amount with at most two decimals, or None. See `parse_amount` for the rules."""
    try:
        reading = _read_amount(text)
    except ArithmeticError:
        return None
    if reading is not None and reading.value >= Decimal(10) ** MAX_INTEGER_DIGITS:
        return None
    return reading


def _read_amount(text: str) -> AmountReading | None:
    cleaned = _CURRENCY_NOISE.sub("", text[: _MAX_AMOUNT_TEXT * 4]).strip()
    if not cleaned or len(cleaned) > _MAX_AMOUNT_TEXT or not _AMOUNT_CHARS.fullmatch(cleaned):
        return None
    if not any(c.isdigit() for c in cleaned):
        return None

    separators = [i for i, c in enumerate(cleaned) if c in ".,"]
    if not separators:
        digits = _grouped(cleaned)
        return AmountReading(money(Decimal(digits))) if digits else None

    last = separators[-1]
    decimal_char = cleaned[last]
    before, after = cleaned[:last], cleaned[last + 1 :]
    if not after.isdigit():
        return None

    other_char = "," if decimal_char == "." else "."
    if other_char in cleaned:
        # Both appear: the last one is the decimal separator, so it may appear once, at most two decimals follow
        # and the other one only before it.
        if cleaned.count(decimal_char) != 1 or len(after) > 2 or cleaned.rfind(other_char) > last:
            return None
        int_digits = _grouped(before)
        return AmountReading(money(Decimal(f"{int_digits}.{after}"))) if int_digits else None

    if len(separators) > 1:
        # The same separator repeated can only be thousands (`1.234.567`).
        digits = _grouped(cleaned)
        return AmountReading(money(Decimal(digits))) if digits else None

    if len(after) <= 2:
        int_digits = _grouped(before)
        return AmountReading(money(Decimal(f"{int_digits}.{after}"))) if int_digits else None
    if len(after) == 3:
        digits = _grouped(cleaned)
        if not digits or cleaned.startswith("0"):
            return None
        return AmountReading(money(Decimal(digits)), ambiguous=True)
    return None


def parse_amount(text: str) -> Decimal | None:
    """Read a printed amount.

    Currency symbols and codes are dropped. With both `.` and `,` the last one is the decimal separator; with one,
    one or two digits after it make it the decimal separator, exactly three make it a thousands separator (see
    `read_amount` for the ambiguity flag), and a repeated one is thousands. Spaces group thousands. Anything that is
    not a plain non-negative number with at most two decimals (`1,234.567`, text, a sign) is None."""
    reading = read_amount(text)
    return None if reading is None else reading.value


# --- dates -----------------------------------------------------------------------------------------------------

_MONTHS = {
    **{name: i for i, name in enumerate(
        ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
         "november", "december"], 1)},
    **{name: i for i, name in enumerate(
        ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)},
    "sept": 9,
    **{name: i for i, name in enumerate(
        ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
         "noviembre", "diciembre"], 1)},
}

_WEEKDAY = r"(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?"
_NUMERIC = re.compile(rf"{_WEEKDAY}(?P<d>\d{{1,2}})[./-](?P<m>\d{{1,2}})[./-](?P<y>\d{{4}}|\d{{2}})", re.I)
_ISO = re.compile(r"(?P<y>\d{4})-(?P<m>\d{2})-(?P<d>\d{2})")
_DAY_MONTH_NAME = re.compile(
    rf"{_WEEKDAY}(?P<d>\d{{1,2}})(?:st|nd|rd|th)?\.?\s+(?:de\s+)?(?P<m>[A-Za-zñ]+)\.?,?\s+(?:de\s+)?(?P<y>\d{{4}})", re.I
)
_MONTH_NAME_DAY = re.compile(
    rf"{_WEEKDAY}(?P<m>[A-Za-z]+)\.?\s+(?P<d>\d{{1,2}})(?:st|nd|rd|th)?,?\s+(?P<y>\d{{4}})", re.I
)
_PATTERNS = (_ISO, _NUMERIC, _DAY_MONTH_NAME, _MONTH_NAME_DAY)
_NOT_BEFORE = r"(?<![\w/.\-])"
_NOT_AFTER = r"(?![\w/\-]|[.,]\d)"


def _build(match: re.Match[str]) -> date | None:
    parts = match.groupdict()
    month_text = parts["m"]
    month = int(month_text) if month_text.isdigit() else _MONTHS.get(month_text.lower())
    year = int(parts["y"])
    if len(parts["y"]) == 2:
        year += 2000
    if month is None:
        return None
    try:
        return date(year, month, int(parts["d"]))
    except ValueError:
        return None


def parse_date(text: str) -> date | None:
    """Read one printed date, or None. Numeric forms are day-first with `.`, `/` or `-` and a two- or four-digit year
    (two digits mean 2000-2099); an English (or Spanish) month name is unambiguous, an optional weekday is ignored,
    and a month with a year but no day is not a date."""
    stripped = text.strip().rstrip(".")
    for pattern in _PATTERNS:
        match = pattern.fullmatch(stripped)
        if match is not None:
            return _build(match)
    return None


def find_date(text: str) -> date | None:
    """The first valid date inside a longer string (a labelled line), or None."""
    for pattern in _PATTERNS:
        for match in re.finditer(_NOT_BEFORE + pattern.pattern + _NOT_AFTER, text, flags=re.I):
            found = _build(match)
            if found is not None:
                return found
    return None


# --- tax ids and totals ------------------------------------------------------------------------------------------

_COUNTRY_PREFIXES = frozenset(EU_VAT_PREFIX.values())


def normalise_tax_id(value: str) -> str:
    """Upper case, no spaces, dots or hyphens, and without a leading EU VAT country prefix (`ES`, `DE`, `EL`, ...).
    Spanish ids start with one letter or a digit, so two leading letters that form a known prefix are one."""
    normalised = normalise_vat(value)
    if len(normalised) > 2 and normalised[:2] in _COUNTRY_PREFIXES:
        return normalised[2:]
    return normalised


def check_totals(base: Decimal, iva: Decimal, total: Decimal) -> bool:
    """Base plus IVA against the printed total: a difference of up to 0.02 is rounding (a 21 % cuota computed on the
    base can differ from the printed one by a cent), more is not."""
    return abs(base + iva - total) <= TOTALS_TOLERANCE
