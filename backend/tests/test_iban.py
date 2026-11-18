import pytest
from pydantic import BaseModel, ValidationError

from app.core.formatting import format_iban
from app.core.iban import is_valid_iban, normalise_iban
from app.schemas.types import PaymentIban

VALID = "ES9121000418450200051332"


class _Holder(BaseModel):
    iban: PaymentIban | None = None


@pytest.mark.parametrize("value", [VALID, "es91 2100 0418 4502 0005 1332", " es91\t2100 0418 4502 0005 1332\n"])
def test_normalise_then_validate_accepts_a_valid_iban(value):
    assert is_valid_iban(normalise_iban(value))


def test_normalise_strips_whitespace_and_upper_cases():
    assert normalise_iban("es91 2100 0418 4502 0005 1332") == VALID


@pytest.mark.parametrize(
    "value",
    [
        "ES9221000418450200051332",  # wrong check digits
        "ES91-2100-0418-4502-0005-1332",  # punctuation
        "91210004184502000513320000",  # no country prefix
        "ES91" + "1" * 31,  # 35 characters
        "",
        "ES91",  # nothing after the check digits
    ],
)
def test_invalid_ibans_fail(value):
    assert not is_valid_iban(value)


def test_other_countries_pass_the_checksum():
    assert is_valid_iban("GB82WEST12345698765432")
    assert is_valid_iban("DE89370400440532013000")


def test_format_iban_groups_of_four():
    assert format_iban(VALID) == "ES91 2100 0418 4502 0005 1332"
    assert len(format_iban(VALID).split(" ")) == 6


def test_format_iban_keeps_a_short_last_group():
    assert format_iban("NO9386011117947") == "NO93 8601 1117 947"


def test_payment_iban_is_normalised():
    assert _Holder(iban="es91 2100 0418 4502 0005 1332").iban == VALID


@pytest.mark.parametrize("blank", ["", "   ", "\t \n"])
def test_payment_iban_blank_becomes_null(blank):
    assert _Holder(iban=blank).iban is None


def test_payment_iban_accepts_34_characters_and_rejects_35():
    assert _Holder(iban="A" * 34).iban == "A" * 34
    with pytest.raises(ValidationError):
        _Holder(iban="A" * 35)
    with pytest.raises(ValidationError):
        _Holder(iban="a" * 30 + " bbbbb")


def test_payment_iban_has_no_checksum():
    assert _Holder(iban="ES0000000000000000000000").iban == "ES0000000000000000000000"
