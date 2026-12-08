# Design

## Context

See `proposal.md` for motivation and the two delta specs for behavior. The backend currently has public `/auth/register`, form-encoded `/auth/login`, a required `users.hashed_password`, and HS256 app JWTs decoded by `get_current_user`. Angular stores the app JWT in `localStorage`, excludes auth calls from its bearer interceptor, and checks for a token in its route guard. `get_owned_entity` depends on the local user's UUID; that boundary must remain intact. There are no active users to migrate. Development and production use a same-origin API; no CORS middleware is needed.

## Goals / Non-Goals

**Goals:**
- Change only the identity proof used at sign-in; keep the local user UUID, app JWT, and ownership checks.
- Fail closed for unconfigured admission and distinguish Google credential failures from disallowed accounts without leaking unnecessary detail.
- Make Google verification and admission testable without live Google calls.

**Non-Goals:**
- Google API access, refresh tokens, consent to additional scopes, Google sign-out, server-side sessions, or an admin interface.
- Email-based linking of legacy password accounts; rollout assumes no existing user records. Preserve the accounting data model and tenant-isolation chokepoint.
- Immediate revocation of already issued app JWTs when an email is removed from configuration; existing expiry and inactive-user checks still apply.

## Decisions

### Browser credential exchange, not Google tokens as API credentials

Use the Google Identity Services sign-in button to obtain a Google OpenID Connect ID token in the browser, then POST it once as JSON to `/api/v1/auth/google`. The backend verifies signature with Google's keys, expiry, issuer, audience against configured `GOOGLE_CLIENT_ID`, and `email_verified`; it issues the existing app JWT with the local UUID as subject. The browser never treats or stores the Google ID token as its API credential. This is the Google ID-token sign-in flow, rather than a server authorization-code flow: no Google API scopes, access token, client secret, or refresh token is needed. A bare client-supplied email or decoded-but-unverified token must never pass the boundary.

Expose the public Google client ID to Angular through an unauthenticated same-origin auth configuration endpoint; it is not a secret. Configure the authorized JavaScript origin in Google Cloud for development and production. Keep Google script loading and sign-in failures visible on the login screen, with a retry path; never load the provider in protected routes. The backend remains the sole authority for approval.

### Configured allowlist and stable user binding

Use a Pydantic settings list provided via JSON-formatted `GOOGLE_ALLOWED_EMAILS` in `backend/.env` (example documented), defaulting to empty. Normalize address casing and whitespace for comparison; require Google's verified email before comparison. On first approved sign-in, insert a local `User` with a unique, non-null `google_sub` and its verified email; on repeat sign-in, resolve by `google_sub`, not email. Reject a subject mismatch on an existing email, a non-approved current email, inactive users, or a new email colliding with another user. If a bound subject's approved email changes, update the local email only if unique; never change its UUID. Rely on database uniqueness plus safe handling of concurrent first sign-ins, with no duplicate users or 500 on the race.

Replace `hashed_password` with `google_sub` through a reviewed Alembic migration. Because there is no legacy-user migration, refuse deployment migration if user rows exist rather than deleting or silently reassigning them. Do not change `LegalEntity.owner_id`.

### Retain app JWT semantics

Retain `create_access_token`, `decode_access_token`, `TokenStore`, bearer interceptor, auth guard and 401 handling; the interceptor exempts the new public auth endpoint(s) instead of the deleted login/register endpoints. Remove the password routes, password hashing dependency and account creation schema. Sign-out still deletes only the app JWT and remembered entity; Google may remain signed in, and a later click may issue a new app JWT if the account is still approved. Disabling a user remains enforced on every API call; removing an email from the allowlist blocks future sign-ins but does not revoke a previously issued JWT until its configured expiry (currently 24 hours).

### Tests at the identity boundary

Inject/override a small Google credential verifier in backend tests, returning controlled verified claims without network requests. Change shared test helpers to create approved identities through the new auth endpoint (or provision a local user and app token when testing unrelated business behavior); keep two-user ownership tests intact. Frontend auth tests stub the Google button/credential callback and backend exchange; protected-route tests keep asserting the same bearer and 401 semantics. Regenerate committed OpenAPI-derived types for the new request/response.

## Risks / Trade-offs

- [The app JWT remains in `localStorage`, including its XSS exposure and non-revocable sign-out] -> Treat this as a deliberate scope boundary; keep script sources constrained and revisit cookie sessions separately if requirements change.
- [Google sign-in depends on Google's script and verification keys] -> Show a retryable login error; never bypass verification or approval when unavailable; mock the verifier in tests.
- [A changed or reassigned Google email could collide with another user] -> Key identity by immutable `sub`, require current approved verified email, and fail closed on conflicts.
- [Configuration removal does not immediately revoke existing app JWTs] -> Document the expiry window and use `is_active` for urgent per-user access suspension; instant allowlist-based revocation would be a different scope.
- [Adding a required Google subject is incompatible with legacy user rows] -> Fail the migration clearly if users exist; no active users are expected, but verify the database before deployment.

## Migration Plan

1. Configure a Google web client with authorized JavaScript origins; set `GOOGLE_CLIENT_ID`, a non-empty `GOOGLE_ALLOWED_EMAILS`, and a strong existing `SECRET_KEY`. Do not commit real email addresses or credentials.
2. Verify the target database contains no users, then apply the reviewed migration. Deploy backend and frontend together because legacy auth endpoints are removed; regenerate and commit API types.
3. Smoke-test approved and rejected Google sign-ins, reload and sign-out, plus two-user tenant isolation.
4. Rollback requires the previous backend/frontend together and a deliberate schema downgrade; any Google-created users must be handled explicitly before downgrading, never silently discarded.
