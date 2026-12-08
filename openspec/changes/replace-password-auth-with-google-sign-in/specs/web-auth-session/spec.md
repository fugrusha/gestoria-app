# Spec Delta

## MODIFIED Requirements

### Requirement: Users can register and sign in from the browser
The system SHALL offer Google sign-in instead of email/password registration and sign-in, and SHALL take an approved user into the app after the backend accepts their Google identity. It SHALL NOT offer a registration or password form.

#### Scenario: Successful sign-in
- **WHEN** a visitor signs in with an approved, verified Google account
- **THEN** a session is established and the user is shown the app's main area

#### Scenario: Wrong credentials
- **WHEN** a visitor submits an invalid or expired Google identity
- **THEN** they stay on sign-in, see that authentication failed, and no new session is established

#### Scenario: Register then sign in
- **WHEN** an approved Google account signs in for the first time
- **THEN** its local account and app session are established without a separate registration form

#### Scenario: Email already registered
- **WHEN** a different Google identity claims an email already bound to another local user
- **THEN** sign-in is denied and the visitor is not signed into that user's account

#### Scenario: Google sign-in cancelled or unavailable
- **WHEN** the visitor cancels Google sign-in or it fails before the backend accepts an identity
- **THEN** the visitor remains on the sign-in screen without a new session and can try again

#### Scenario: Account not approved
- **WHEN** Google sign-in succeeds but the backend rejects the identity as unapproved
- **THEN** the visitor stays on sign-in, sees an access-denied message, and no new session is established

#### Scenario: No registration screen
- **WHEN** a visitor opens the former registration address
- **THEN** they are redirected to the sign-in screen and cannot register with a password

### Requirement: Authenticated calls carry the session
The system SHALL send the application-issued bearer token with every API call to a protected route and SHALL NOT send it to the Google sign-in route.

#### Scenario: Protected call
- **WHEN** a signed-in user opens a screen that loads data from a protected route
- **THEN** the request carries the user's application bearer token

#### Scenario: Google sign-in call
- **WHEN** the browser submits a Google identity to the backend for sign-in
- **THEN** it sends no existing application bearer token with that request

### Requirement: A rejected session ends cleanly
The system SHALL end the session and send the user to sign in when a protected API call responds 401, and SHALL NOT treat a rejected Google sign-in attempt as an ended session.

#### Scenario: Token no longer valid
- **WHEN** a protected API call responds 401 (for example, an expired token)
- **THEN** the stored session is cleared and the user is taken to the sign-in screen

#### Scenario: Failed sign-in does not loop
- **WHEN** the Google sign-in call itself is rejected
- **THEN** the visitor sees the error on the sign-in screen and is not redirected in a loop
