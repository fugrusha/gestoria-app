# Tasks

## 1. Backend identity and admission

- [x] 1.1 Add `GOOGLE_CLIENT_ID` and fail-closed JSON-list `GOOGLE_ALLOWED_EMAILS` settings, document example configuration and rollout constraints in `backend/.env.example` and `backend/AGENTS.md`; verify unset/empty lists deny sign-in in backend tests.
- [x] 1.2 Add the reviewed `users.google_sub` uniqueness migration and remove `hashed_password` without deleting or reassigning existing rows; verify migration refuses nonempty `users` and upgrades an empty Postgres database.
- [x] 1.3 Add a replaceable Google ID-token verifier and `POST /api/v1/auth/google` plus public client-ID configuration endpoint; verify signature/issuer/audience/expiry and verified-email rejection, allowlist normalization, first and repeated sign-in, subject/email collisions, concurrent creation, inactive users and failure without network calls in backend tests.
- [x] 1.4 Remove public register/password login, related password schemas/dependencies, and update shared backend auth helpers while retaining the current local-user JWT and `get_owned_entity`; verify former endpoints cannot authenticate and run `make test-backend`, including two-user 404 isolation.

## 2. API handoff and Angular sign-in

- [x] 2.1 Return typed Google sign-in request/response and public configuration schemas, regenerate `frontend/src/app/api/schema.ts` from the backend, and verify frontend type generation has no unintended schema drift.
- [x] 2.2 Replace login and registration UI with a Google Identity Services button, handle script/configuration failures, cancellation, approval denial and success in Spanish and English, and redirect `/register` to `/login`; verify both-language auth-screen tests cover success/failure and no password form remains.
- [x] 2.3 Exchange the Google credential once through `AuthService` for the existing app JWT, exempt only public Google auth/config calls in the interceptor, and keep `TokenStore`, guard, 401 and sign-out behavior; verify auth service/interceptor/guard tests cover no bearer on sign-in, bearer on protected requests and reload/sign-out.
- [x] 2.4 Update `frontend/AGENTS.md` and setup instructions with the new auth behavior and Google origin configuration; verify `make test-frontend` and the frontend build pass.

## 3. Integration checks

- [x] 3.1 Run `make test` and OpenSpec strict validation; verify no Google network call occurs in automated tests and approved and unapproved accounts cannot cross the entity-ownership boundary.
- [ ] 3.2 With Google credentials and authorized origins configured, manually verify approved sign-in, rejected unapproved sign-in, reload, expiry handling and sign-out against the running app; record any manual steps that cannot run without owner-provided Google configuration.
