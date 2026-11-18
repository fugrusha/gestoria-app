# exchange-rates Specification

## Purpose

Gives the signed-in user the European Central Bank's euro reference rate for a currency and a date, resolved to the latest earlier day that has one, and a stateless euro conversion of an amount at a rate, so a foreign-currency ingreso can be converted at the devengo date without arithmetic in the browser.

## Requirements

### Requirement: The rate of a currency on a date can be looked up
The system SHALL return, for a supported foreign currency and a date, the ECB euro reference rate as units of that currency per 1 EUR, an exact decimal string, together with the requested date, the date of the observation it comes from and the source `ecb`, and SHALL answer 401 without a valid token.

#### Scenario: A working day
- **WHEN** the rate of USD is requested for a date on which the ECB published one
- **THEN** the answer carries that rate as published, the requested date and an observation date equal to it

#### Scenario: Rate kept exact
- **WHEN** the ECB's rate for a date is 1.0840
- **THEN** the answer carries the rate as the string "1.0840" with no float conversion, and a rate with five decimals keeps all five

#### Scenario: No token
- **WHEN** the lookup is requested without a valid bearer token
- **THEN** the system responds 401

### Requirement: A day without a rate uses the latest earlier rate
The system SHALL answer a date on which the ECB published no rate (a weekend or a TARGET closing day) with the rate of the latest earlier day that has one, and SHALL report that day as the observation date, different from the requested date.

#### Scenario: Weekend
- **WHEN** the rate is requested for a Saturday
- **THEN** the answer is the rate of the preceding Friday, with that Friday as its observation date and the Saturday as the requested date

#### Scenario: TARGET holiday
- **WHEN** the rate is requested for 1 January, or for Easter Monday
- **THEN** the answer is the rate of the last published day before it

#### Scenario: Spanish holiday that is not a TARGET holiday
- **WHEN** the rate is requested for 12 October and the ECB published one that day
- **THEN** the answer is that day's rate and the observation date equals the requested date

#### Scenario: Nothing in reach
- **WHEN** the ECB has no rate within the ten days up to the requested date
- **THEN** the system responds 404 and does not invent a rate

### Requirement: Only supported currencies are looked up
The system SHALL accept USD as the foreign currency and SHALL respond 422 to EUR, to any other currency code and to a malformed one, without calling the ECB.

#### Scenario: USD supported
- **WHEN** the rate of USD is requested for a valid date
- **THEN** the lookup is answered

#### Scenario: Euro is not looked up
- **WHEN** the rate of EUR is requested
- **THEN** the system responds 422

#### Scenario: Unsupported or malformed code
- **WHEN** the rate of XYZ, "usd" or "US" is requested
- **THEN** the system responds 422

### Requirement: Looked-up rates are cached
The system SHALL keep every rate it reads from the ECB, keyed by currency and observation date, and SHALL answer a later request for a cached observation date without calling the ECB. A cached rate SHALL NOT be changed by a later lookup.

#### Scenario: Second request for the same day
- **WHEN** the rate of a working day is requested twice
- **THEN** the second answer is the same rate and the ECB is called once

#### Scenario: Another user asks
- **WHEN** a different user requests a date another user already looked up
- **THEN** the answer is the same rate, since rates are public data and carry no tenant information

#### Scenario: Cached rate survives an outage
- **WHEN** the rate of a date is cached and the ECB cannot be reached
- **THEN** the lookup still answers from the cache

### Requirement: An unreachable ECB is reported, not hidden
The system SHALL answer a lookup that needs the ECB when it cannot be reached, answers with an error status or returns an unreadable body with 502 and a message saying the rate could not be fetched, and SHALL store nothing from a failed call.

#### Scenario: ECB unavailable
- **WHEN** the rate of an uncached date is requested and the ECB does not answer
- **THEN** the system responds 502 with a message and caches nothing

#### Scenario: Unreadable answer
- **WHEN** the ECB answers with a body that has no usable rate
- **THEN** the system responds 502 and caches nothing

### Requirement: An amount can be converted to euros at a rate
The system SHALL return, for an amount and a rate given as decimal strings, the euro amount as the amount divided by the rate rounded once to the cent, half up, SHALL reject an amount that is not a decimal with at most two fractional digits or a rate that is not above zero with at most eight, and SHALL do the same arithmetic as the one that sets an income's euro base.

#### Scenario: Conversion
- **WHEN** 1000.00 is converted at 1.0840
- **THEN** the answer is 922.51

#### Scenario: Rounding half up
- **WHEN** an amount and rate give exactly half a cent, such as 0.01 at 2
- **THEN** the answer is rounded up to 0.01 (0.005 becomes 0.01)

#### Scenario: Same figure as the income
- **WHEN** an income is saved with the same amount and rate
- **THEN** its base amount equals the conversion's answer

#### Scenario: Invalid rate
- **WHEN** the rate is 0, negative or not a number
- **THEN** the system responds 422

#### Scenario: Invalid amount
- **WHEN** the amount is not a decimal or has three fractional digits
- **THEN** the system responds 422

#### Scenario: No token
- **WHEN** a conversion is requested without a valid bearer token
- **THEN** the system responds 401
