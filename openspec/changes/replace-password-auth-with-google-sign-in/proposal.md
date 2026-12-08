# Proposal

## Why

Password registration and sign-in add friction to an invite-only personal accounting tool, while the current registration endpoint does not enforce invitations. Google sign-in should make access easier without changing how the existing API authenticates requests or isolates legal entities.

## What Changes

- **BREAKING** Replace public email/password registration and login with Google sign-in for pre-approved email addresses only. Unapproved, unverified, and inactive accounts cannot sign in.
- Configure the approved email list and Google client ID; a missing or empty approved list grants no access.
- On the first successful sign-in, create a local user bound to Google's stable account identifier; subsequent sign-ins return to that user. No existing-user migration is required because there are no active users.
- Keep issuing the application's existing JWT bearer token, including the current reload, expiry, sign-out, and protected-route behavior.
- Remove registration UI and password UI, and replace their auth tests with Google sign-in and approval tests.

## Capabilities

### New Capabilities

- `account-access`: Server-side Google identity verification, configured admission policy, and binding to a local user.

### Modified Capabilities

- `web-auth-session`: Replace browser registration/password sign-in with Google sign-in while retaining the existing app JWT session behavior.

## Impact

- Backend auth routes, user schema/model and Alembic migration, settings and environment example, Google ID-token verification dependency, auth and shared backend test helpers.
- Frontend login route and component, auth service and interceptor exemption, bilingual copy, generated API types and auth screen tests. Entity-scoped API and ownership checks stay unchanged.
- Google OAuth client configuration for the authorized site origin; no admin screen, invitation table, server-side session store, or legacy-user linking.
