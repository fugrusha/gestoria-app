import re

# Two letters, two check digits, then 1-30 letters or digits (an IBAN is at most 34 characters).
_SHAPE = re.compile(r"[A-Z]{2}[0-9]{2}[A-Z0-9]{1,30}", re.ASCII)


def normalise_iban(value: str) -> str:
    """Without any whitespace and in upper case, the one form an IBAN is stored and compared in."""
    return "".join(value.split()).upper()


def is_valid_iban(value: str) -> bool:
    """The shape and the mod-97 checksum of ISO 13616, on an already normalised value. Per-country lengths are not
    checked: the checksum catches nearly every typo and a table of lengths would be data to maintain."""
    if not _SHAPE.fullmatch(value):
        return False
    # Move the first four characters to the end and read letters as 10-35: A=10 ... Z=35 (int(c, 36) does this).
    rearranged = value[4:] + value[:4]
    number = int("".join(str(int(char, 36)) for char in rearranged))
    return number % 97 == 1
