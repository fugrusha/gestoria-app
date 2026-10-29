# web-auth-session Specification

## Purpose

Lets an invited user register and sign in from the browser and keeps them signed in across page reloads, ending the session cleanly when the backend rejects their token.

## Requirements

### Requirement: Users can register and sign in from the browser
The system SHALL provide registration and sign-in screens that use the backend's existing account routes, and SHALL take the user into the app after a successful sign-in.

#### Scenario: Successful sign-in
- **WHEN** a registered user submits a correct email and password
- **THEN** a session is established and the user is shown the app's main area

#### Scenario: Wrong credentials
- **WHEN** a user submits an incorrect email or password
- **THEN** the user stays on the sign-in screen and sees that the credentials were rejected, and no session is established

#### Scenario: Register then sign in
- **WHEN** a new user registers with an unused email
- **THEN** the user is signed in, or is taken to sign in, without having to re-enter their details more than once

#### Scenario: Email already registered
- **WHEN** a user registers with an email that already has an account
- **THEN** the screen reports that the email is already registered and creates no session

### Requirement: The session survives a page reload
The system SHALL keep a signed-in user signed in after a browser reload until the session ends.

#### Scenario: Reload while signed in
- **WHEN** a signed-in user reloads the page
- **THEN** they remain signed in and see the same area without re-entering credentials

#### Scenario: Not signed in
- **WHEN** a visitor with no session opens any area of the app other than sign-in and registration
- **THEN** they are sent to the sign-in screen

### Requirement: Authenticated calls carry the session
The system SHALL send the session's bearer token with every API call to a protected route and SHALL NOT send it to the sign-in or registration routes.

#### Scenario: Protected call
- **WHEN** a signed-in user opens a screen that loads data from a protected route
- **THEN** the request carries the user's bearer token

### Requirement: A rejected session ends cleanly
The system SHALL end the session and send the user to sign in when a protected API call responds 401, and SHALL NOT treat a failed sign-in attempt as an ended session.

#### Scenario: Token no longer valid
- **WHEN** a protected API call responds 401 (for example, an expired token)
- **THEN** the stored session is cleared and the user is taken to the sign-in screen

#### Scenario: Failed sign-in does not loop
- **WHEN** the sign-in call itself responds 401
- **THEN** the user sees the credentials error on the sign-in screen and is not redirected in a loop

### Requirement: Users can sign out
The system SHALL let a signed-in user end their session from the app.

#### Scenario: Sign out
- **WHEN** a signed-in user chooses to sign out
- **THEN** the stored session is cleared, and returning to the app requires signing in again
