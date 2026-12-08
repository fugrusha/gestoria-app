# Spec Delta

## Purpose

Controls admission to the personal accounting application through verified Google identities and a configured list of approved email addresses, while preserving local user identity for data ownership.

## ADDED Requirements

### Requirement: Only approved verified Google identities can enter
The system SHALL accept Google sign-in only after verifying the identity token's validity and intended application, confirming the email is verified, and matching the email against the configured approved-address list without case sensitivity. A missing or empty list SHALL approve nobody.

#### Scenario: Approved verified account
- **WHEN** a valid Google identity for a verified, approved email is presented
- **THEN** the system can establish an application sign-in for that identity

#### Scenario: Email not approved
- **WHEN** a valid Google identity has an email absent from the approved list
- **THEN** sign-in is denied and no local user or application token is created

#### Scenario: Unverified email
- **WHEN** a Google identity reports an unverified email, even one on the approved list
- **THEN** sign-in is denied and no local user or application token is created

#### Scenario: Invalid or foreign token
- **WHEN** the identity token is invalid, expired, or intended for a different application
- **THEN** sign-in is denied and no local user or application token is created

#### Scenario: Approval not configured
- **WHEN** the approved list is missing or empty
- **THEN** every Google sign-in is denied

### Requirement: Google accounts bind to local users
The system SHALL bind a local user to Google's stable account identifier, create the user on the first approved sign-in, and use that same local user on later sign-ins. It SHALL NOT silently bind an existing user to another Google account based only on matching email.

#### Scenario: First approved sign-in
- **WHEN** an approved Google account signs in for the first time
- **THEN** exactly one active local user is created and used for the application token

#### Scenario: Repeat sign-in
- **WHEN** the same Google account signs in again while still approved
- **THEN** the existing local user and its owned legal entities are retained

#### Scenario: Different Google identity claims an existing email
- **WHEN** a different Google account presents an approved email already associated with a local user
- **THEN** sign-in is denied rather than granting that user's access

#### Scenario: Inactive local user
- **WHEN** a bound local user is inactive
- **THEN** Google sign-in is denied and no application token is issued

### Requirement: Password entry cannot grant access
The system SHALL NOT expose public password registration or password sign-in after Google sign-in replaces them.

#### Scenario: Legacy registration and login
- **WHEN** a client attempts to register or sign in using the former password endpoints
- **THEN** neither request creates a user or an application token
