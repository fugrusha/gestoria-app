import pytest

from app.core.eu import (
    EU_VAT_PREFIX,
    has_vat_prefix,
    is_foreign_eu,
    normalise_vat,
    vat_matches_country,
)

# Spelled out on purpose: this table is the one the frontend's copy is checked against.
EXPECTED_PREFIXES = {
    "AT": "AT", "BE": "BE", "BG": "BG", "CY": "CY", "CZ": "CZ", "DE": "DE", "DK": "DK",
    "EE": "EE", "ES": "ES", "FI": "FI", "FR": "FR", "GR": "EL", "HR": "HR", "HU": "HU",
    "IE": "IE", "IT": "IT", "LT": "LT", "LU": "LU", "LV": "LV", "MT": "MT", "NL": "NL",
    "PL": "PL", "PT": "PT", "RO": "RO", "SE": "SE", "SI": "SI", "SK": "SK",
}  # fmt: skip


def test_prefix_table_is_the_27_member_states():
    assert EU_VAT_PREFIX == EXPECTED_PREFIXES
    assert len(EU_VAT_PREFIX) == 27


@pytest.mark.parametrize("country", sorted(EXPECTED_PREFIXES))
def test_every_member_state_is_foreign_except_spain(country):
    assert is_foreign_eu(country) is (country != "ES")


@pytest.mark.parametrize("country", ["US", "GB", "XI", "CH", "NO", None, ""])
def test_non_members_are_not_foreign_eu(country):
    assert is_foreign_eu(country) is False


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("de 123 456 789", "DE123456789"),
        ("DE123456789", "DE123456789"),
        ("de.123.456.789", "DE123456789"),
        ("ie-6388047-v", "IE6388047V"),
        ("  EL 123456789 ", "EL123456789"),
    ],
)
def test_normalise_vat(raw, expected):
    assert normalise_vat(raw) == expected


def test_has_vat_prefix_uses_the_vat_prefix_not_the_iso_code():
    assert has_vat_prefix("GR", "EL123456789") is True
    assert has_vat_prefix("GR", "GR123456789") is False
    assert has_vat_prefix("DE", "de 123 456 789") is True
    assert has_vat_prefix("DE", "123456789") is False
    assert has_vat_prefix("US", "US123") is False


def test_austrian_vat_numbers_keep_their_letter_after_the_prefix():
    assert has_vat_prefix("AT", "ATU12345678") is True
    assert vat_matches_country("AT", "ATU12345678") is True


@pytest.mark.parametrize(
    ("country", "tax_id", "ok"),
    [
        ("FR", "FR12345678901", True),
        ("GR", "EL123456789", True),
        ("GR", "GR123456789", False),
        ("DE", "FR12345678901", False),
        ("DE", "D123456789", False),
        ("DE", "123456789", True),  # no leading letters: accepted as given, nothing guessed
        ("DE", None, True),
        ("DE", "", True),
        (None, "FR12345678901", True),
        ("US", "FR12345678901", True),
        ("GB", "GB123456789", True),
        ("XI", "XI123456789", True),
        ("ES", "FR12345678901", True),  # Spain is not checked
    ],
)
def test_vat_matches_country(country, tax_id, ok):
    assert vat_matches_country(country, tax_id) is ok
