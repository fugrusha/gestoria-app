"""EU member states and their VAT-number prefixes, for Modelo 349.

Only services follow the general B2B rule here, so the UK and Northern Ireland (`XI`, goods
only) are deliberately absent: a client there is not an intra-EU operator for services.
"""

import re

# ISO 3166-1 alpha-2 country -> the prefix of its VAT numbers. Greece is the only member whose
# VAT prefix (EL) differs from its ISO code (GR).
EU_VAT_PREFIX: dict[str, str] = {
    "AT": "AT",
    "BE": "BE",
    "BG": "BG",
    "CY": "CY",
    "CZ": "CZ",
    "DE": "DE",
    "DK": "DK",
    "EE": "EE",
    "ES": "ES",
    "FI": "FI",
    "FR": "FR",
    "GR": "EL",
    "HR": "HR",
    "HU": "HU",
    "IE": "IE",
    "IT": "IT",
    "LT": "LT",
    "LU": "LU",
    "LV": "LV",
    "MT": "MT",
    "NL": "NL",
    "PL": "PL",
    "PT": "PT",
    "RO": "RO",
    "SE": "SE",
    "SI": "SI",
    "SK": "SK",
}

HOME_COUNTRY = "ES"

_SEPARATORS = re.compile(r"[\s.\-]")
_LEADING_LETTERS = re.compile(r"^[A-Z]+")


def normalise_vat(tax_id: str) -> str:
    """Upper case with spaces, dots and hyphens removed; the stored value is never changed."""
    return _SEPARATORS.sub("", tax_id).upper()


def is_foreign_eu(country: str | None) -> bool:
    """An EU member state other than Spain, i.e. a client whose services go on Modelo 349."""
    return country is not None and country != HOME_COUNTRY and country in EU_VAT_PREFIX


def has_vat_prefix(country: str, tax_id: str) -> bool:
    """True when the tax id starts with the VAT prefix of an EU `country`."""
    prefix = EU_VAT_PREFIX.get(country)
    return prefix is not None and normalise_vat(tax_id).startswith(prefix)


def vat_matches_country(country: str | None, tax_id: str | None) -> bool:
    """Whether storing `tax_id` for a client in `country` is acceptable.

    Only an EU client other than Spain is checked, and only when the tax id starts with letters:
    those letters must then be the country's prefix. A tax id with no leading letters, or none
    at all, is accepted as given (nothing is guessed or added).
    """
    if country is None or tax_id is None or not is_foreign_eu(country):
        return True
    normalised = normalise_vat(tax_id)
    if _LEADING_LETTERS.match(normalised) is None:
        return True
    return normalised.startswith(EU_VAT_PREFIX[country])
