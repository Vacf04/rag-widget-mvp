# Auth Flow verification

**Verdict**: FAIL
**Proofs**: `proofs.md` at fb9aeca
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > POST /auth/register > creates tenant and returns 24h accessToken without cookies` | yes |
| C2 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > POST /auth/register > rejects duplicate email with 409` | no - contradicts spec AUTH-01 AC 2: asserts HTTP 409 `"E-mail já cadastrado"` instead of generic HTTP 400 and skips password hashing on duplicate, leaking timing |
| C3 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > POST /auth/register > rejects invalid payload and unknown properties with 400` | yes |
| C4 | `frontend/src/features/auth/actions/register-action.spec.ts` `registerAction > stores httpOnly access_token cookie and redirects to / on success` | yes |
| C5 | `frontend/src/features/auth/components/register-form.spec.tsx` `RegisterForm > validates fields onTouched on blur without submitting` | yes |
| C6 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > POST /auth/login > authenticates valid credentials and returns accessToken without cookies` | no - only asserts `typeof accessToken === 'string'`; never verifies JWT signature, `sub === tenant.id`, or 24h (`exp - iat === 86400`) expiration |
| C7 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > POST /auth/login > returns 401 Credenciais inválidas for invalid credentials` | yes |
| C8 | `frontend/src/features/auth/actions/login-action.spec.ts` `loginAction > stores httpOnly access_token cookie and redirects to / on success` | yes |
| C9 | `frontend/src/features/auth/components/login-form.spec.tsx` `LoginForm > validates fields onTouched on blur without submitting` | yes |
| C10 | `frontend/src/app/(dashboard)/layout.spec.tsx` `Route protection layouts > redirects unauthenticated visitor on dashboard to /login` | yes |
| C11 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > GET /auth/me > returns tenant profile without passwordHash` | yes |
| C12 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > GET /auth/me > returns 401 when token is missing or invalid` | yes |
| C13 | `frontend/src/features/auth/components/user-menu.spec.tsx` `UserMenu > renders Meus dados link and invokes logoutAction on Sair` | yes |
| C14 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > PUT /auth/me > updates name and email without changing password` | yes |
| C15 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > PUT /auth/me > updates password when currentPassword matches` | yes |
| C16 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > PUT /auth/me > rejects password change with missing or wrong currentPassword and duplicate email` | yes |
| C17 | `frontend/src/features/auth/components/account-form.spec.tsx` `AccountForm > pre-fills tenant data and submits updates with success feedback` | yes |
| C18 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > DELETE /auth/me > deletes tenant and rejects subsequent replay of the same JWT with 401` | yes |
| C19 | `frontend/src/features/auth/components/delete-account-dialog.spec.tsx` `DeleteAccountDialog > opens confirmation dialog and calls deleteAccountAction on confirm` | yes |
| C20 | `backend/test/auth.e2e-spec.ts` `AuthController (e2e) > Rate limiting > returns 429 after 5 login requests within 60 seconds` | yes |
| C21 | `backend/src/modules/auth/auth.service.spec.ts` `AuthService > maps PostgreSQL unique constraint 23505 to ConflictException on register` | no - contradicts spec AUTH-08 edge case: asserts `ConflictException` (409) `"E-mail já cadastrado"` instead of generic HTTP 400 |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| `POST /auth/register` returns HTTP 409 `"E-mail já cadastrado"` and short-circuits before scrypt hashing on duplicate email, contradicting spec AUTH-01 AC 2 (anti-enumeration HTTP 400 with generic error and similar response timing) | `backend/src/modules/auth/auth.service.ts:48-58` throws `ConflictException('E-mail já cadastrado')` before `passwordProvider.hash()`; throwaway timing probe measured `43.36ms` (new) vs `0.21ms` (duplicate); `backend/test/auth.e2e-spec.ts:282-304` (C2) asserts `409` | Run `passwordProvider.hash(dto.password)` before checking/rejecting existing email so timing matches normal registration, throw `BadRequestException` (HTTP 400) with a generic non-enumerating error message, and update C2 (`auth.e2e-spec.ts` + `auth.service.spec.ts`) to assert HTTP 400, generic message, and password hashing execution on duplicate | cc87f88 - C2 |
| Concurrent duplicate email (`23505`) on `POST /auth/register` maps to HTTP 409 `"E-mail já cadastrado"`, contradicting spec AUTH-08 edge case (anti-enumeration HTTP 400) | `backend/src/modules/auth/auth.service.ts:75-78` throws `ConflictException('E-mail já cadastrado')` on `23505`; `backend/src/modules/auth/auth.service.spec.ts:148-165` (C21) asserts `ConflictException` | Map PostgreSQL `23505` in `AuthService.register()` to `BadRequestException` (HTTP 400) with the same generic non-enumerating error message, and update C21 (`auth.service.spec.ts`) to assert `BadRequestException` | cc87f88 - C21 |
| C6 (`POST /auth/login` E2E) does not verify that `accessToken` is a valid 24-hour JWT with `sub = tenant.id` | `backend/test/auth.e2e-spec.ts:353-357` only asserts `expect(typeof response.body.data.accessToken).toBe('string')`; any non-JWT string or wrong TTL would still pass | Verify `response.body.data.accessToken` with `jwtService.verifyAsync` in `auth.e2e-spec.ts` and assert `decoded.sub` matches the registered tenant ID, `decoded.email === 'login@acme.com'`, and `decoded.exp - decoded.iat === 86_400` | cc87f88 - C6 |
