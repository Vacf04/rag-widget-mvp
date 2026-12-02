# Auth Flow Specification

**Approved**: 2026-12-02 - user: "aprovado"

## Problem Statement

`rag-widget-mvp` currently has a scaffolded NestJS backend and Next.js frontend with no authentication or tenant account management. Companies (tenants) cannot register, sign in, access a protected dashboard, update their profile, or delete their account. We need a lean, stateless JWT end-to-end authentication flow so every subsequent dashboard feature (documents, widget, conversations, notifications) operates under a verified `tenantId`.

## Goals

- [ ] Allow a company (1 account = 1 tenant) to register with automatic login, sign in, and stay authenticated for 24 hours via a stateless JWT stored in a Next.js `httpOnly` cookie.
- [ ] Protect authenticated backend endpoints (`GET /auth/me`, `PUT /auth/me`, `DELETE /auth/me`) and Next.js dashboard routes (`/`, `/account`) using the JWT's `tenantId` (`sub`) exclusively.
- [ ] Provide complete frontend UI for `/login`, `/register`, authenticated dashboard `/` with user dropdown ("Meus dados" and "Sair"), and `/account` (profile/password editing + confirmed account deletion), all using React Hook Form + Zod with `mode: "onTouched"`.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| Email verification | Explicitly excluded by user ("sem verificação de email no momento"). |
| Refresh tokens & sessions table | Explicitly excluded by user ("JWT simples sem tabela de sessões... nada de refresh"). |
| Forgot / reset password flow | Not requested in MVP scope. |
| Multiple roles / users per tenant | Global rule in `AGENTS.md`: 1 company = 1 tenant. |
| OAuth / social login | Simple email + password authentication only. |
| Documents, Widget, Conversations, Notifications pages | Separate features; dashboard `/` shows initial tenant overview only. |

---

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Target repository and git init | `/home/vittor/Documentos/Projetos/FullStack/rag-widget-mvp` with `git init` | Confirmed by user in discussion. | y |
| Post-login/register redirect & guest route guard | Redirect to `/` (authenticated dashboard showing tenant data from `GET /auth/me`); authenticated users visiting `/login` or `/register` redirect to `/` | Confirmed by user in discussion. | y |
| Registration form fields & password minimum | `name`, `email`, `password` (min 8 chars), `confirmPassword` | Confirmed by user in discussion. | y |
| User dropdown & account page | Dropdown has "Meus dados" and "Sair"; "Meus dados" allows editing `name`, `email`, and optional password (`currentPassword` + `newPassword`) via `PUT /auth/me`, plus "Excluir conta" with simple confirmation dialog calling `DELETE /auth/me` | Confirmed by user in discussion. | y |
| Route path for "Meus dados" | `/account` | Matches English route convention in `frontend/AGENTS.md` (`/login`, `/register`, `/documents`, `/widget`, `/conversations`). | y |
| `httpOnly` cookie name and flags | Cookie named `access_token` with `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, `maxAge: 86400`, `secure: NODE_ENV === 'production'` | Standard Next.js secure cookie configuration matching 24h JWT expiration. | y |
| Strict rate limit on `/auth/login` and `/auth/register` | 5 requests per 60 seconds per IP (`@Throttle({ default: { limit: 5, ttl: 60_000 } })`) | Enforces `backend/AGENTS.md` strict rate limiting on `/auth` routes while keeping normal usage smooth. | y |
| Email normalization | Trim whitespace and lowercase `email` on register, login, and profile update | Prevents duplicate accounts differing only by letter casing. | y |
| Local upload directory cleanup on `DELETE /auth/me` | Delete `tenants` row (cascading all child tables in PostgreSQL) and remove `uploads/<tenantId>/` recursively if it exists (ignoring `ENOENT`) | Prevents orphaned files on disk without failing deletion when no uploads exist. | y |
| Observability & External dependencies | Standard NestJS `AllExceptionsFilter` logging without logging passwords or JWTs; external-dependency failure is N/A because auth calls no external third-party APIs | Implicit-requirement dimensions sweep bounded to auth scope. | y |

**Open questions:** none - all resolved or logged above (required before the spec is confirmed).

---

## User Stories

### P1: Tenant Registration with Auto-Login ⭐ MVP

**User Story**: As a company representative, I want to register my company account and be automatically signed in so that I can immediately access the dashboard.

**Why P1**: Entry point for every new tenant; required for end-to-end authentication.

**Acceptance Criteria**:

1. WHEN a client sends `POST /auth/register` with valid `name` (1–120 chars), valid `email` (max 255 chars), and `password` (8–128 chars) THEN the backend SHALL create a `tenants` record with normalized lowercase `email`, a hashed password, and a unique generated `publicKey`, and return HTTP `201` with `ApiResponse<{ accessToken: string }>` containing a JWT signed with `JWT_SECRET` expiring in 24 hours without setting any HTTP cookie.
2. IF `POST /auth/register` receives an `email` that already exists (case-insensitive) THEN the backend SHALL return HTTP `400` with `ApiResponse` error generic, because we dont want enumaration, by the way we need the time of response very similar.
3. IF `POST /auth/register` receives invalid fields, missing fields, `password` shorter than 8 characters, strings exceeding `@MaxLength`, or unknown properties THEN the backend SHALL return HTTP `400` via the global `ValidationPipe`.
4. WHEN a guest submits valid `name`, `email`, `password` (min 8 chars), and matching `confirmPassword` on `/register` THEN the frontend Server Action SHALL call `POST /auth/register`, store the returned `accessToken` in the `httpOnly` cookie `access_token` (`maxAge: 86400`), and redirect the browser to `/`.
5. WHILE a guest is filling `/register`, WHEN a field is blurred or edited after being touched (`mode: "onTouched"`) with invalid data (empty name, invalid email, password < 8 chars, or mismatched `confirmPassword`) THEN the frontend SHALL display the inline validation error for that field without submitting the form.
6. WHILE the `/register` form is submitting THEN the frontend SHALL disable the submit button and show a loading state.
7. IF `POST /auth/register` returns an error (such as `409` or network failure) THEN the `/register` form SHALL display the error message to the user and remain on `/register`.
8. WHEN a guest clicks the link to sign in on `/register` THEN the frontend SHALL navigate to `/login`.

**Independent Test**: Open `/register`, fill valid company name, email, password, and confirm password, submit, verify `httpOnly` cookie is set and browser lands on `/` displaying the new tenant's name and email.

---

### P1: Tenant Login & Route Protection ⭐ MVP

**User Story**: As a registered tenant, I want to sign in with my email and password and have my dashboard protected so that only authenticated sessions access my tenant panel.

**Why P1**: Core authentication flow and tenant isolation boundary.

**Acceptance Criteria**:

1. WHEN a client sends `POST /auth/login` with an existing `email` and matching `password` THEN the backend SHALL return HTTP `200` with `ApiResponse<{ accessToken: string }>` containing a 24-hour JWT (`sub` = `tenant.id`) without setting any HTTP cookie.
2. IF `POST /auth/login` receives a non-existent `email` or an incorrect `password` THEN the backend SHALL return HTTP `401` with `ApiResponse` error `"Credenciais inválidas"`.
3. WHEN a guest submits valid `email` and `password` on `/login` THEN the frontend Server Action SHALL call `POST /auth/login`, store the returned `accessToken` in the `httpOnly` cookie `access_token` (`maxAge: 86400`), and redirect the browser to `/`.
4. WHILE a guest is filling `/login`, WHEN a field is blurred or edited after being touched (`mode: "onTouched"`) with invalid data (invalid email or empty password) THEN the frontend SHALL display the inline validation error for that field without submitting the form.
5. WHILE the `/login` form is submitting THEN the frontend SHALL disable the submit button and show a loading state.
6. IF `POST /auth/login` returns an error (such as `401` or network failure) THEN the `/login` form SHALL display the error message to the user and remain on `/login`.
7. WHEN a guest clicks the link to create an account on `/login` THEN the frontend SHALL navigate to `/register`.
8. IF an unauthenticated visitor (no `access_token` cookie or invalid/expired JWT) requests `/` or `/account` THEN the frontend SHALL redirect the visitor to `/login`.
9. WHILE a tenant has a valid `access_token` cookie, WHEN the tenant navigates to `/login` or `/register` THEN the frontend SHALL redirect the tenant to `/`.

**Independent Test**: Sign in on `/login` with registered credentials, verify redirect to `/`; attempt to visit `/login` while authenticated and verify redirect back to `/`; clear cookies and visit `/` and verify redirect to `/login`.

---

### P1: Tenant Profile Retrieval (`GET /auth/me`), Dashboard Shell & Logout ⭐ MVP

**User Story**: As an authenticated tenant, I want to see my company data on the dashboard and have a user menu to access "Meus dados" or sign out so that I can manage my session.

**Why P1**: Validates JWT guard end-to-end, displays authenticated state on `/`, and provides logout.

**Acceptance Criteria**:

1. WHEN an authenticated client sends `GET /auth/me` with a valid `Authorization: Bearer <accessToken>` header THEN the backend SHALL resolve `tenantId` exclusively from the JWT `sub` claim and return HTTP `200` with `ApiResponse<{ id, name, email, publicKey, createdAt }>` excluding `passwordHash`.
2. IF `GET /auth/me` is called without a Bearer token, with a malformed/expired JWT, or for a deleted `tenantId` THEN the backend SHALL return HTTP `401`.
3. WHEN an authenticated tenant loads `/` THEN the dashboard layout SHALL fetch the tenant via `GET /auth/me`, render the header with a user dropdown menu displaying the tenant's name/email and options **"Meus dados"** and **"Sair"**, and render the initial dashboard overview displaying the tenant's `name`, `email`, and `publicKey`.
4. WHEN an authenticated tenant clicks **"Meus dados"** in the user dropdown THEN the frontend SHALL navigate to `/account`.
5. WHEN an authenticated tenant clicks **"Sair"** in the user dropdown THEN the frontend Server Action SHALL delete the `access_token` cookie and redirect the browser to `/login`.

**Independent Test**: Log in, verify `/` displays tenant name, email, and `publicKey`; open the user dropdown, click "Sair", verify redirect to `/login` and that `/` is no longer accessible.

---

### P2: Edit Tenant Profile (`PUT /auth/me`) & Delete Account (`DELETE /auth/me`)

**User Story**: As an authenticated tenant, I want to edit my company name, email, and optionally my password, or permanently delete my account from the "Meus dados" page so that I have full control over my account.

**Why P2**: Explicitly requested account management lifecycle on `/account` (`PUT /auth/me` and `DELETE /auth/me`).

**Acceptance Criteria**:

1. WHEN an authenticated client sends `PUT /auth/me` with valid `name` (1–120 chars) and `email` (valid email, max 255 chars) without password fields THEN the backend SHALL update only the authenticated tenant's `name` and normalized `email` and return HTTP `200` with `ApiResponse<{ id, name, email, publicKey, createdAt }>` excluding `passwordHash`.
2. WHEN an authenticated client sends `PUT /auth/me` including both `currentPassword` and `newPassword` (8–128 chars) where `currentPassword` matches the stored hash THEN the backend SHALL update `name`, `email`, and `passwordHash` and return HTTP `200` with the updated tenant payload.
3. IF `PUT /auth/me` includes `newPassword` without a valid matching `currentPassword` THEN the backend SHALL return HTTP `400` (when `currentPassword` is missing) or HTTP `401` (when `currentPassword` is incorrect) without modifying the tenant record.
4. IF `PUT /auth/me` attempts to change `email` to one already used by another tenant THEN the backend SHALL return HTTP `409` with `ApiResponse` error `"E-mail já cadastrado"`.
5. WHEN an authenticated tenant loads `/account` THEN the frontend SHALL display a form pre-filled with the tenant's current `name` and `email` plus optional `currentPassword`, `newPassword`, and `confirmNewPassword` fields using React Hook Form + Zod (`mode: "onTouched"`), and a danger-zone **"Excluir conta"** button.
6. WHEN an authenticated tenant submits valid changes on `/account` THEN the frontend Server Action SHALL call `PUT /auth/me`, refresh the displayed tenant data, and show a success feedback message.
7. WHEN an authenticated client sends `DELETE /auth/me` with a valid JWT THEN the backend SHALL delete the authenticated tenant from `tenants` (cascading related records in PostgreSQL), remove `uploads/<tenantId>/` if present, and return HTTP `200` with `ApiResponse<{ deleted: true }>`.
8. WHEN an authenticated tenant clicks **"Excluir conta"** on `/account` THEN the frontend SHALL open a confirmation Dialog displaying *"Tem certeza? Essa ação é irreversível"* with cancel and confirm **"Excluir conta"** buttons.
9. WHEN the tenant confirms **"Excluir conta"** in the confirmation Dialog THEN the frontend Server Action SHALL call `DELETE /auth/me`, delete the `access_token` cookie, and redirect the browser to `/login`.

**Independent Test**: Navigate to `/account` via dropdown "Meus dados", update company name and verify persistence on reload; change password and verify login works with new password; click "Excluir conta", confirm in dialog, verify redirect to `/login` and that old credentials return `401`.

---

## Edge Cases

- IF more than 5 requests within 60 seconds hit `POST /auth/login` or `POST /auth/register` from the same client THEN the backend SHALL return HTTP `429` via `@nestjs/throttler`.
- IF two concurrent `POST /auth/register` requests use the same email THEN the database unique constraint on `tenants.email` SHALL prevent duplicates and the backend SHALL return HTTP `400` for the conflicting request btw we need to avoid enumeration.
- IF a tenant deletes their account (`DELETE /auth/me`) and then replays the previously issued JWT against `GET /auth/me`, `PUT /auth/me`, or `DELETE /auth/me` THEN the backend SHALL return HTTP `401`.
- IF `GET /auth/me` returns `401` during a protected page load in Next.js (e.g., expired token or deleted tenant) THEN the frontend SHALL redirect to `/login` without crashing.
- IF `uploads/<tenantId>/` does not exist when `DELETE /auth/me` runs THEN the backend SHALL still complete the deletion and return HTTP `200`.
- The system SHALL ensure all authentication screens (`/login`, `/register`, `/`, `/account`) remain usable at both desktop (`1280px`) and mobile (`375px`) viewport widths in Light Mode using semantic theme tokens (`--primary`).

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| AUTH-01 | P1: Tenant Registration with Auto-Login (Backend `POST /auth/register`) | Phase 1-2 | Verified |
| AUTH-02 | P1: Tenant Registration with Auto-Login (Frontend `/register` + cookie) | Phase 3-4 | Verified |
| AUTH-03 | P1: Tenant Login & Route Protection (Backend `POST /auth/login`) | Phase 1-2 | Verified |
| AUTH-04 | P1: Tenant Login & Route Protection (Frontend `/login` + route guards) | Phase 3-4 | Verified |
| AUTH-05 | P1: Tenant Profile Retrieval (`GET /auth/me`), Dashboard Shell & Logout | Phase 1-4 | Verified |
| AUTH-06 | P2: Edit Tenant Profile (`PUT /auth/me` + `/account` form) | Phase 1-4 | Verified |
| AUTH-07 | P2: Delete Account (`DELETE /auth/me` + confirmation dialog) | Phase 1-4 | Verified |
| AUTH-08 | Edge Cases: Rate limiting, concurrent email uniqueness, deleted-tenant JWT rejection | Phase 1-2 | Verified |

**Coverage:** 8 total, 8 mapped to tasks, 0 unmapped

---

## Sources

- User request & clarifying answers captured in `.specs/features/auth-flow/context.md`.
- `AGENTS.md`, `backend/AGENTS.md`, `frontend/AGENTS.md` - monorepo architecture, conventions, and visual theme rules.
- `backend/src/infra/database/schema.ts` - `tenants` table definition (`id`, `name`, `email`, `passwordHash`, `publicKey`, `createdAt`) and cascading foreign keys.

---

## Success Criteria

- [ ] A new user can register on `/register`, land automatically authenticated on `/`, inspect their tenant data, edit their profile and password on `/account`, sign out via the dropdown, sign back in on `/login`, and permanently delete their account with confirmation.
- [ ] Backend unit and E2E tests plus frontend Vitest + RTL tests pass for all 8 requirement IDs (`AUTH-01` through `AUTH-08`).
- [ ] No `passwordHash` is ever returned by any API endpoint, and the JWT is stored exclusively in an `httpOnly` cookie in Next.js (never set by the NestJS backend).
