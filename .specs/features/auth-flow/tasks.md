# Auth Flow Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/auth-flow/design.md`
**Status**: In Progress
**Approved**: 2026-12-02 - user: "subagentes por lote"
**Build**: `cd backend && npm run build && npm run lint; cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint`
**Run backend-unit**: `cd backend && npx vitest run src/modules/auth --reporter=verbose`
**Run backend-e2e**: `cd backend && npx vitest run --config ./vitest.config.e2e.ts test/auth.e2e-spec.ts --reporter=verbose`
**Run frontend-unit**: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npx vitest run src/features/auth src/app --reporter=verbose`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `backend/AGENTS.md`, `frontend/AGENTS.md`, `backend/vitest.config.ts`, `backend/vitest.config.e2e.ts`, `frontend/vitest.config.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Backend Interfaces / Module wiring | none | Build & lint gate only | `backend/src/modules/auth/interfaces/*.ts` | `cd backend && npm run build && npm run lint` |
| Backend Provider / DTO / Guard / Service / Controller | unit | All branches; 1:1 to spec ACs; every listed edge case | `backend/src/modules/auth/**/*.spec.ts` | `cd backend && npm test` |
| Backend HTTP E2E | e2e | All `/auth/*` routes: happy + validation + conflict + unauthorized + rate limit + deleted-tenant replay | `backend/test/auth.e2e-spec.ts` | `cd backend && npm run test:e2e` |
| Frontend UI Primitives (`shadcn/ui`) | none | Build & lint gate only (thin Radix/Tailwind wrappers) | `frontend/src/components/ui/*.tsx` | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint` |
| Frontend Schemas / Session Utils / Server Actions / Feature Components / Layouts | unit | All validation rules (`onTouched`), cookie flags, redirects, error states, dialog confirmation | `frontend/src/features/auth/**/*.spec.{ts,tsx}` and `frontend/src/app/**/*.spec.tsx` | `cd frontend && npm test` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick (Backend) | After backend unit-tested tasks | `cd backend && npm test` |
| Full (Backend) | After backend E2E tasks | `cd backend && npm test && npm run test:e2e` |
| Quick (Frontend) | After frontend unit-tested tasks | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |
| Build | After config/interface/primitive tasks and phase completion | `cd backend && npm run build && npm run lint && npm test && cd ../frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |

---

## Execution Plan

Phases are ordered and run sequentially - each phase completes before the next begins, and tasks within a phase execute in order.

### Phase 1: Backend Auth Core

Foundational contracts, password hashing, DTO validation, JWT guard, and business logic.

```
T1 → T2 → T3 → T4 → T5
```

### Phase 2: Backend Auth HTTP & E2E

HTTP controller, module wiring, and full NestJS HTTP pipeline E2E tests.

```
T5 → T6 → T7
```

### Phase 3: Frontend Auth Infrastructure & Server Actions

UI primitives, Zod schemas, `httpOnly` cookie session utilities, and Server Actions.

```
T7 → T8 → T9 → T10 → T11 → T12 → T13 → T14 → T15
```

### Phase 4: Frontend Auth Screens & Protected Dashboard

Login, register, user dropdown, route-protected layouts, dashboard overview, and account management page.

```
T15 → T16 → T17 → T18 → T19 → T20 → T21
```

---

## Task Breakdown

### T1: Install `@nestjs/jwt` and define backend auth interfaces

**What**: Install `@nestjs/jwt` in `backend/package.json` and define `JwtPayload`, `AuthenticatedTenant`, `AuthTokenPayload`, `TenantProfile`, and `DeleteAccountResult` interfaces.
**Where**: `backend/src/modules/auth/interfaces/auth.interface.ts`
**Depends on**: None
**Reuses**: `backend/src/infra/database/schema.ts`
**Requirement**: AUTH-01, AUTH-03, AUTH-05, AUTH-06, AUTH-07

**Done when**:

- [x] `@nestjs/jwt` installed in `backend/package.json`
- [x] All 5 auth interfaces exported from `backend/src/modules/auth/interfaces/auth.interface.ts`
- [x] Gate check passes: `cd backend && npm run build && npm run lint`

**Tests**: none
**Gate**: build
**Commit**: `chore(auth): install @nestjs/jwt and define auth domain interfaces`

---

### T2: Implement `PasswordProvider` with scrypt hashing

**What**: Implement `PasswordProvider` (`hash` and `verify` using Node `crypto.scrypt` with 16-byte random salt and `crypto.timingSafeEqual`) with co-located unit tests.
**Where**: `backend/src/modules/auth/providers/password.provider.ts`
**Depends on**: T1
**Reuses**: `node:crypto`
**Requirement**: AUTH-01, AUTH-03, AUTH-06

**Done when**:

- [x] `hash()` generates unique per-call `<saltHex>:<keyHex>` hashes
- [x] `verify()` returns `true` for matching password, `false` for wrong password or malformed stored hash
- [x] Unit tests in `password.provider.spec.ts` pass (at least 4 tests)
- [x] Gate check passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add scrypt password hashing provider`

---

### T3: Create validated auth DTOs (`RegisterDto`, `LoginDto`, `UpdateMeDto`)

**What**: Define `RegisterDto`, `LoginDto`, and `UpdateMeDto` with `class-validator` rules including `@MaxLength` on every string field, plus co-located unit tests.
**Where**: `backend/src/modules/auth/dto/auth.dto.ts`
**Depends on**: T2
**Reuses**: `class-validator`
**Requirement**: AUTH-01, AUTH-03, AUTH-06

**Done when**:

- [x] `RegisterDto` enforces `name` (1..120), `email` (`@IsEmail`, max 255), `password` (8..128)
- [x] `LoginDto` enforces `email` (`@IsEmail`, max 255), `password` (1..128)
- [x] `UpdateMeDto` enforces `name` (1..120), `email` (`@IsEmail`, max 255), optional `currentPassword` (max 128), optional `newPassword` (8..128)
- [x] Unit tests in `auth.dto.spec.ts` pass (at least 6 tests)
- [x] Gate check passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add validated auth DTOs with MaxLength bounds`

---

### T4: Implement `JwtAuthGuard` and `@CurrentTenant()` decorator

**What**: Implement `JwtAuthGuard` (verifies Bearer JWT via `JwtService`, checks tenant existence in `DRIZZLE_DB`, attaches `request.tenant`) and `@CurrentTenant()` parameter decorator, with co-located unit tests.
**Where**: `backend/src/modules/auth/guards/jwt-auth.guard.ts`
**Depends on**: T3
**Reuses**: `backend/src/infra/database/database.module.ts`, `backend/src/infra/database/schema.ts`, `backend/src/modules/auth/interfaces/auth.interface.ts`
**Requirement**: AUTH-05, AUTH-08

**Done when**:

- [x] Valid Bearer JWT for existing tenant attaches `{ id, email }` to `request.tenant` and returns `true`
- [x] Missing header, non-Bearer scheme, invalid/expired token, or deleted tenant throws `UnauthorizedException`
- [x] Unit tests in `jwt-auth.guard.spec.ts` pass (at least 5 tests)
- [x] Gate check passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add JwtAuthGuard with tenant existence check`

---

### T5: Implement `AuthService`

**What**: Implement `AuthService` with `register`, `login`, `getMe`, `updateMe`, and `deleteMe` (email normalization, `pk_` publicKey generation, 24h JWT signing, Postgres `23505` conflict handling, password change verification, and `uploads/<tenantId>` cleanup), with co-located unit tests.
**Where**: `backend/src/modules/auth/auth.service.ts`
**Depends on**: T4
**Reuses**: `backend/src/infra/database/database.module.ts`, `backend/src/common/config/env.config.ts`, `backend/src/modules/auth/providers/password.provider.ts`
**Requirement**: AUTH-01, AUTH-03, AUTH-05, AUTH-06, AUTH-07, AUTH-08

**Done when**:

- [x] `register()` normalizes email, hashes password, generates unique `publicKey`, inserts tenant, maps duplicate email / Postgres `23505` to `ConflictException('E-mail já cadastrado')`, returns `{ accessToken }`
- [x] `login()` verifies normalized email + password, throws `UnauthorizedException('Credenciais inválidas')` on failure, returns `{ accessToken }`
- [x] `getMe()` returns `{ id, name, email, publicKey, createdAt }` without `passwordHash` or throws `UnauthorizedException` if missing
- [x] `updateMe()` updates `name`/`email`, checks email uniqueness (`409`), validates `currentPassword` (`400` if missing, `401` if wrong) when `newPassword` is provided
- [x] `deleteMe()` deletes tenant row, removes `uploads/<tenantId>/` ignoring `ENOENT`, returns `{ deleted: true }`
- [x] Unit tests in `auth.service.spec.ts` pass (at least 12 tests)
- [x] Gate check passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): implement AuthService for register, login, and me lifecycle`

---

### T6: Implement `AuthController`, `AuthModule`, and wire into `AppModule`

**What**: Create `AuthController` (`POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/me`, `DELETE /auth/me` with `ApiResponseUtil.success` and strict `@Throttle` 5/60s on register/login), create `AuthModule` with `JwtModule.registerAsync({ expiresIn: '24h' })`, and import `AuthModule` in `AppModule`, with controller unit tests.
**Where**: `backend/src/modules/auth/auth.controller.ts`
**Depends on**: T5
**Reuses**: `backend/src/common/utils/response.util.ts`, `backend/src/app.module.ts`, `backend/src/modules/auth/auth.service.ts`, `backend/src/modules/auth/guards/jwt-auth.guard.ts`
**Requirement**: AUTH-01, AUTH-03, AUTH-05, AUTH-06, AUTH-07, AUTH-08

**Done when**:

- [x] All 5 routes return via `ApiResponseUtil.success(...)` with exact status codes (`201` register, `200` others) and never set cookies
- [x] `@Throttle({ default: { limit: 5, ttl: 60_000 } })` applied to `register` and `login`
- [x] `AuthModule` imported in `AppModule` and exports `JwtAuthGuard` and `JwtModule`
- [x] Unit tests in `auth.controller.spec.ts` pass (at least 5 tests)
- [x] Gate check passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add AuthController and wire AuthModule into AppModule`

---

### T7: Add backend Auth E2E test suite

**What**: Create full HTTP E2E tests in `backend/test/auth.e2e-spec.ts` exercising `ValidationPipe`, `AllExceptionsFilter`, `ThrottlerGuard`, `JwtAuthGuard`, `AuthController`, `AuthService`, and `PasswordProvider` with an in-memory `DRIZZLE_DB` override.
**Where**: `backend/test/auth.e2e-spec.ts`
**Depends on**: T6
**Reuses**: `backend/src/app.module.ts`, `backend/src/common/filters/all-exceptions.filter.ts`, `backend/test/app.e2e-spec.ts`
**Requirement**: AUTH-01, AUTH-03, AUTH-05, AUTH-06, AUTH-07, AUTH-08

**Done when**:

- [x] Covers `POST /auth/register` (`201`, no `Set-Cookie`, 24h JWT, `409` duplicate, `400` validation)
- [x] Covers `POST /auth/login` (`200`, no `Set-Cookie`, `401` invalid credentials)
- [x] Covers `GET /auth/me` (`200` without `passwordHash`, `401` missing/invalid token)
- [x] Covers `PUT /auth/me` (`200` profile update, `200` password update, `400` missing `currentPassword`, `401` wrong `currentPassword`, `409` duplicate email)
- [x] Covers `DELETE /auth/me` (`200` `{ deleted: true }` and subsequent replay of JWT returning `401`)
- [x] Covers rate limit `429` after 5 requests on `/auth/login`
- [x] Gate check passes: `cd backend && npm test && npm run test:e2e`

**Tests**: e2e
**Gate**: full
**Commit**: `test(auth): add backend E2E tests for auth routes and guards`

---

### T8: Install Radix UI primitives and add shadcn/ui components

**What**: Install `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, and `@radix-ui/react-label` in `frontend/package.json` and add Light Mode shadcn/ui primitives (`input.tsx`, `label.tsx`, `card.tsx`, `dialog.tsx`, `dropdown-menu.tsx`) using semantic theme tokens and `cn()`.
**Where**: `frontend/src/components/ui/input.tsx`
**Depends on**: T7
**Reuses**: `frontend/src/lib/utils.ts`, `frontend/src/components/ui/button.tsx`, `frontend/src/app/globals.css`
**Requirement**: AUTH-02, AUTH-04, AUTH-05, AUTH-06, AUTH-07

**Done when**:

- [x] Radix packages installed and `input.tsx`, `label.tsx`, `card.tsx`, `dialog.tsx`, `dropdown-menu.tsx` created in `frontend/src/components/ui/`
- [x] Zero literal Tailwind green classes (`bg-green-500`, etc.); only semantic tokens (`--primary`, `bg-card`, `border-border`, etc.)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint`

**Tests**: none
**Gate**: build
**Commit**: `chore(ui): add shadcn/ui input, label, card, dialog, and dropdown-menu primitives`

---

### T9: Create frontend auth types and Zod validation schemas

**What**: Create `frontend/src/features/auth/types/index.ts` and `frontend/src/features/auth/schemas/auth-schemas.ts` (`loginSchema`, `registerSchema`, `updateAccountSchema`) with co-located unit tests.
**Where**: `frontend/src/features/auth/schemas/auth-schemas.ts`
**Depends on**: T8
**Reuses**: `zod`
**Requirement**: AUTH-02, AUTH-04, AUTH-06

**Done when**:

- [x] `TenantProfile`, `AuthTokenPayload`, `DeleteAccountResult`, and `AuthActionResult` exported from `frontend/src/features/auth/types/index.ts`
- [x] `loginSchema`, `registerSchema` (min 8 chars + `confirmPassword` match), and `updateAccountSchema` (optional password change requiring `currentPassword` + matching `confirmNewPassword`) implemented
- [x] Unit tests in `auth-schemas.spec.ts` pass (at least 6 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add frontend auth types and Zod schemas`

---

### T10: Create Next.js `httpOnly` cookie session utilities

**What**: Implement `AUTH_COOKIE_NAME`, `setAuthCookie`, `clearAuthCookie`, `getAuthToken`, and `getCurrentTenant` (calling `apiClient<TenantProfile>('/auth/me', { token })`) with co-located unit tests.
**Where**: `frontend/src/features/auth/utils/session.ts`
**Depends on**: T9
**Reuses**: `frontend/src/lib/api-client.ts`, `frontend/src/features/auth/types/index.ts`
**Requirement**: AUTH-02, AUTH-04, AUTH-05

**Done when**:

- [x] `setAuthCookie()` sets `access_token` with `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, `maxAge: 86400`, `secure: process.env.NODE_ENV === 'production'`
- [x] `clearAuthCookie()` deletes `access_token`
- [x] `getCurrentTenant()` returns `null` when cookie is absent or `GET /auth/me` fails/returns `401`, and returns `TenantProfile` on `200`
- [x] Unit tests in `session.spec.ts` pass (at least 5 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add Next.js httpOnly cookie session helpers`

---

### T11: Create `login-action.ts` Server Action

**What**: Implement `loginAction` Server Action validating input with `loginSchema`, calling `POST /auth/login` via `apiClient`, setting the `httpOnly` cookie, and redirecting to `/` (outside `try/catch`), with co-located unit tests.
**Where**: `frontend/src/features/auth/actions/login-action.ts`
**Depends on**: T10
**Reuses**: `frontend/src/lib/api-client.ts`, `frontend/src/features/auth/utils/session.ts`, `frontend/src/features/auth/schemas/auth-schemas.ts`
**Requirement**: AUTH-04

**Done when**:

- [x] Successful login sets `access_token` cookie and calls `redirect('/')`
- [x] Backend error (`401`) or network failure returns `{ success: false, message }` without setting cookie
- [x] Unit tests in `login-action.spec.ts` pass (at least 3 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add login Server Action`

---

### T12: Create `register-action.ts` Server Action

**What**: Implement `registerAction` Server Action validating input with `registerSchema`, calling `POST /auth/register` via `apiClient`, storing the returned `accessToken` in the `httpOnly` cookie (auto-login), and redirecting to `/`, with co-located unit tests.
**Where**: `frontend/src/features/auth/actions/register-action.ts`
**Depends on**: T11
**Reuses**: `frontend/src/lib/api-client.ts`, `frontend/src/features/auth/utils/session.ts`, `frontend/src/features/auth/schemas/auth-schemas.ts`
**Requirement**: AUTH-02

**Done when**:

- [x] Successful registration sets `access_token` cookie and calls `redirect('/')`
- [x] Backend error (`409`) or network failure returns `{ success: false, message }` without setting cookie
- [x] Unit tests in `register-action.spec.ts` pass (at least 3 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add register Server Action with auto-login`

---

### T13: Create `logout-action.ts` Server Action

**What**: Implement `logoutAction` Server Action clearing the `access_token` `httpOnly` cookie and redirecting to `/login`, with co-located unit tests.
**Where**: `frontend/src/features/auth/actions/logout-action.ts`
**Depends on**: T12
**Reuses**: `frontend/src/features/auth/utils/session.ts`
**Requirement**: AUTH-05

**Done when**:

- [x] `logoutAction()` clears `access_token` cookie and calls `redirect('/login')`
- [x] Unit tests in `logout-action.spec.ts` pass (at least 1 test)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add logout Server Action`

---

### T14: Create `update-account-action.ts` Server Action

**What**: Implement `updateAccountAction` Server Action sending `PUT /auth/me` with the stored Bearer token, revalidating dashboard paths on success, and returning `AuthActionResult<TenantProfile>`, with co-located unit tests.
**Where**: `frontend/src/features/auth/actions/update-account-action.ts`
**Depends on**: T13
**Reuses**: `frontend/src/lib/api-client.ts`, `frontend/src/features/auth/utils/session.ts`, `frontend/src/features/auth/schemas/auth-schemas.ts`
**Requirement**: AUTH-06

**Done when**:

- [x] Sends `PUT /auth/me` with `name`, `email`, and optional `currentPassword`/`newPassword`
- [x] Calls `revalidatePath('/', 'layout')` on success and returns `{ success: true, message, data }`
- [x] Returns `{ success: false, message }` on missing token, API error (`400`/`401`/`409`), or network failure
- [x] Unit tests in `update-account-action.spec.ts` pass (at least 4 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add update-account Server Action`

---

### T15: Create `delete-account-action.ts` Server Action

**What**: Implement `deleteAccountAction` Server Action sending `DELETE /auth/me` with the stored Bearer token, clearing the `httpOnly` cookie, and redirecting to `/login`, with co-located unit tests.
**Where**: `frontend/src/features/auth/actions/delete-account-action.ts`
**Depends on**: T14
**Reuses**: `frontend/src/lib/api-client.ts`, `frontend/src/features/auth/utils/session.ts`
**Requirement**: AUTH-07

**Done when**:

- [x] Successful `DELETE /auth/me` clears `access_token` cookie and calls `redirect('/login')`
- [x] API error or network failure returns `{ success: false, message }` without clearing cookie
- [x] Unit tests in `delete-account-action.spec.ts` pass (at least 3 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add delete-account Server Action`

---

### T16: Create `LoginForm` component and `/login` route

**What**: Implement `LoginForm` using React Hook Form + Zod (`mode: "onTouched"`), shadcn/ui `Card`/`Input`/`Label`/`Button`, loading state, error banner, link to `/register`, and wire `frontend/src/app/(auth)/login/page.tsx`, with co-located RTL tests.
**Where**: `frontend/src/features/auth/components/login-form.tsx`
**Depends on**: T15
**Reuses**: `frontend/src/features/auth/actions/login-action.ts`, `frontend/src/features/auth/schemas/auth-schemas.ts`, `frontend/src/components/ui/`
**Requirement**: AUTH-04

**Done when**:

- [x] Uses `useForm` with `zodResolver(loginSchema)` and `mode: 'onTouched'`
- [x] Shows inline validation error on blur without submitting; disables submit button with loading text while submitting; renders server error banner; links to `/register`
- [x] RTL tests in `login-form.spec.tsx` pass (at least 4 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add LoginForm component and /login page`

---

### T17: Create `RegisterForm` component and `/register` route

**What**: Implement `RegisterForm` (`name`, `email`, `password`, `confirmPassword`) using React Hook Form + Zod (`mode: "onTouched"`), loading state, error banner, link to `/login`, and wire `frontend/src/app/(auth)/register/page.tsx`, with co-located RTL tests.
**Where**: `frontend/src/features/auth/components/register-form.tsx`
**Depends on**: T16
**Reuses**: `frontend/src/features/auth/actions/register-action.ts`, `frontend/src/features/auth/schemas/auth-schemas.ts`, `frontend/src/components/ui/`
**Requirement**: AUTH-02

**Done when**:

- [x] Uses `useForm` with `zodResolver(registerSchema)` and `mode: 'onTouched'`
- [x] Validates empty name, invalid email, password < 8 chars, and mismatched `confirmPassword` on blur without submitting; disables button while submitting; renders server error; links to `/login`
- [x] RTL tests in `register-form.spec.tsx` pass (at least 4 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add RegisterForm component and /register page`

---

### T18: Create `UserMenu` dropdown component

**What**: Implement `UserMenu` dropdown displaying tenant name/email with **"Meus dados"** link (`/account`) and **"Sair"** action (`logoutAction`), with co-located RTL tests.
**Where**: `frontend/src/features/auth/components/user-menu.tsx`
**Depends on**: T17
**Reuses**: `frontend/src/components/ui/dropdown-menu.tsx`, `frontend/src/features/auth/actions/logout-action.ts`
**Requirement**: AUTH-05

**Done when**:

- [x] Displays tenant name/email trigger and opens dropdown with **"Meus dados"** (`/account`) and **"Sair"** (invokes `logoutAction`)
- [x] RTL tests in `user-menu.spec.tsx` pass (at least 2 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add UserMenu dropdown with Meus dados and Sair`

---

### T19: Create `(auth)` and `(dashboard)` protected layouts and `/` dashboard page

**What**: Remove default `frontend/src/app/page.tsx`, create `(auth)/layout.tsx` (redirects authenticated tenants to `/`), `(dashboard)/layout.tsx` (redirects unauthenticated visitors to `/login`, renders header with `UserMenu`), and `(dashboard)/page.tsx` (displays tenant `name`, `email`, and `publicKey`), with unit tests for route protection.
**Where**: `frontend/src/app/(dashboard)/layout.tsx`
**Depends on**: T18
**Reuses**: `frontend/src/features/auth/utils/session.ts`, `frontend/src/features/auth/components/user-menu.tsx`
**Requirement**: AUTH-04, AUTH-05

**Done when**:

- [x] Default `frontend/src/app/page.tsx` removed so `/` resolves cleanly to `(dashboard)/page.tsx`
- [x] `(dashboard)/layout.tsx` redirects to `/login` when `getCurrentTenant()` returns `null` and renders `UserMenu` when authenticated
- [x] `(auth)/layout.tsx` redirects to `/` when `getCurrentTenant()` returns a tenant
- [x] `(dashboard)/page.tsx` displays tenant `name`, `email`, and `publicKey`
- [x] Unit tests in `frontend/src/app/(dashboard)/layout.spec.tsx` pass (at least 3 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add route-protected auth and dashboard layouts with tenant overview`

---

### T20: Create `AccountForm` component

**What**: Implement `AccountForm` pre-filled with tenant `name` and `email` plus optional `currentPassword`, `newPassword`, and `confirmNewPassword` using React Hook Form + Zod (`mode: "onTouched"`), calling `updateAccountAction`, with co-located RTL tests.
**Where**: `frontend/src/features/auth/components/account-form.tsx`
**Depends on**: T19
**Reuses**: `frontend/src/features/auth/actions/update-account-action.ts`, `frontend/src/features/auth/schemas/auth-schemas.ts`, `frontend/src/components/ui/`
**Requirement**: AUTH-06

**Done when**:

- [x] Pre-fills `name` and `email` from initial tenant props
- [x] Validates fields with `mode: 'onTouched'`, submits via `updateAccountAction`, displays success or error feedback
- [x] RTL tests in `account-form.spec.tsx` pass (at least 3 tests)
- [x] Gate check passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(auth): add AccountForm component for profile and password updates`

---

### T21: Create `DeleteAccountDialog` component and `/account` page

**What**: Implement `DeleteAccountDialog` (danger-zone **"Excluir conta"** trigger opening Dialog with *"Tem certeza? Essa ação é irreversível"* and confirm **"Excluir conta"** button calling `deleteAccountAction`) and wire `frontend/src/app/(dashboard)/account/page.tsx`, with co-located RTL tests and full monorepo build gate.
**Where**: `frontend/src/features/auth/components/delete-account-dialog.tsx`
**Depends on**: T20
**Reuses**: `frontend/src/components/ui/dialog.tsx`, `frontend/src/features/auth/actions/delete-account-action.ts`, `frontend/src/features/auth/components/account-form.tsx`
**Requirement**: AUTH-06, AUTH-07

**Done when**:

- [x] Clicking **"Excluir conta"** opens Dialog showing *"Tem certeza? Essa ação é irreversível"*
- [x] Confirming **"Excluir conta"** invokes `deleteAccountAction`; canceling closes Dialog without calling action
- [x] `/account` page renders `AccountForm` and `DeleteAccountDialog` for the authenticated tenant
- [x] RTL tests in `delete-account-dialog.spec.tsx` pass (at least 3 tests)
- [x] Gate check passes: full Build gate (backend build + lint + unit + e2e, frontend build + lint + unit)

**Tests**: unit
**Gate**: build
**Commit**: `feat(auth): add DeleteAccountDialog and /account page`

---

## Checks

**C1** - `POST /auth/register` creates normalized tenant with hashed password and unique `publicKey`, returns `201` with 24h JWT `accessToken` and no `Set-Cookie` header (AUTH-01, AC 1)
Proof: run backend-e2e | ✓ AuthController (e2e) > POST /auth/register > creates tenant and returns 24h accessToken without cookies

**C2** - `POST /auth/register` returns generic `400` without email enumeration and with similar response timing on duplicate email (case-insensitive) (AUTH-01, AC 2)
Proof: run backend-e2e | ✓ AuthController (e2e) > POST /auth/register > rejects duplicate email with generic 400 and similar response timing

**C3** - `POST /auth/register` returns `400` on invalid input, short password (< 8), over-length strings, or unknown fields (AUTH-01, AC 3)
Proof: run backend-e2e | ✓ AuthController (e2e) > POST /auth/register > rejects invalid payload and unknown properties with 400

**C4** - `registerAction` calls `POST /auth/register`, sets `httpOnly` `access_token` cookie (`maxAge: 86400`), and redirects to `/` (AUTH-02, AC 4)
Proof: run frontend-unit | ✓ registerAction > stores httpOnly access_token cookie and redirects to / on success

**C5** - `RegisterForm` validates fields with `mode: "onTouched"` on blur without submitting, disables submit while loading, displays API errors, and links to `/login` (AUTH-02, AC 5-8)
Proof: run frontend-unit | ✓ RegisterForm > validates fields onTouched on blur without submitting

**C6** - `POST /auth/login` returns `200` with 24h JWT `accessToken` and no `Set-Cookie` header for valid credentials (AUTH-03, AC 1)
Proof: run backend-e2e | ✓ AuthController (e2e) > POST /auth/login > authenticates valid credentials and returns accessToken without cookies

**C7** - `POST /auth/login` returns `401` `"Credenciais inválidas"` for wrong password or unknown email (AUTH-03, AC 2)
Proof: run backend-e2e | ✓ AuthController (e2e) > POST /auth/login > returns 401 Credenciais inválidas for invalid credentials

**C8** - `loginAction` calls `POST /auth/login`, sets `httpOnly` `access_token` cookie (`maxAge: 86400`), and redirects to `/` (AUTH-04, AC 3)
Proof: run frontend-unit | ✓ loginAction > stores httpOnly access_token cookie and redirects to / on success

**C9** - `LoginForm` validates fields with `mode: "onTouched"` on blur without submitting, shows loading state, displays API errors, and links to `/register` (AUTH-04, AC 4-7)
Proof: run frontend-unit | ✓ LoginForm > validates fields onTouched on blur without submitting

**C10** - Protected dashboard layout redirects unauthenticated visitors to `/login`, and guest auth layout redirects authenticated tenants to `/` (AUTH-04, AC 8-9)
Proof: run frontend-unit | ✓ Route protection layouts > redirects unauthenticated visitor on dashboard to /login

**C11** - `GET /auth/me` resolves `tenantId` from JWT `sub` and returns `200` with `{ id, name, email, publicKey, createdAt }` excluding `passwordHash` (AUTH-05, AC 1)
Proof: run backend-e2e | ✓ AuthController (e2e) > GET /auth/me > returns tenant profile without passwordHash

**C12** - `GET /auth/me` returns `401` without Bearer token or with invalid/expired JWT (AUTH-05, AC 2)
Proof: run backend-e2e | ✓ AuthController (e2e) > GET /auth/me > returns 401 when token is missing or invalid

**C13** - `UserMenu` displays "Meus dados" (`/account`) and "Sair", and `logoutAction` clears `access_token` cookie and redirects to `/login` (AUTH-05, AC 3-5)
Proof: run frontend-unit | ✓ UserMenu > renders Meus dados link and invokes logoutAction on Sair

**C14** - `PUT /auth/me` updates `name` and normalized `email` and returns updated profile without `passwordHash` (AUTH-06, AC 1)
Proof: run backend-e2e | ✓ AuthController (e2e) > PUT /auth/me > updates name and email without changing password

**C15** - `PUT /auth/me` updates password when `currentPassword` matches and `newPassword` is valid (AUTH-06, AC 2)
Proof: run backend-e2e | ✓ AuthController (e2e) > PUT /auth/me > updates password when currentPassword matches

**C16** - `PUT /auth/me` returns `400` when `currentPassword` is missing or `401` when `currentPassword` is wrong, and `409` on duplicate email (AUTH-06, AC 3-4)
Proof: run backend-e2e | ✓ AuthController (e2e) > PUT /auth/me > rejects password change with missing or wrong currentPassword and duplicate email

**C17** - `AccountForm` pre-fills tenant data, validates `onTouched`, calls `updateAccountAction`, and shows feedback (AUTH-06, AC 5-6)
Proof: run frontend-unit | ✓ AccountForm > pre-fills tenant data and submits updates with success feedback

**C18** - `DELETE /auth/me` deletes tenant, removes upload dir (ignoring `ENOENT`), returns `200` `{ deleted: true }`, and rejects subsequent JWT replay with `401` (AUTH-07, AC 7; AUTH-08)
Proof: run backend-e2e | ✓ AuthController (e2e) > DELETE /auth/me > deletes tenant and rejects subsequent replay of the same JWT with 401

**C19** - `DeleteAccountDialog` shows *"Tem certeza? Essa ação é irreversível"* confirmation and invokes `deleteAccountAction` on confirm, which clears cookie and redirects to `/login` (AUTH-07, AC 8-9)
Proof: run frontend-unit | ✓ DeleteAccountDialog > opens confirmation dialog and calls deleteAccountAction on confirm

**C20** - Strict rate limit returns `429` after 5 requests within 60 seconds on `POST /auth/login` (AUTH-08)
Proof: run backend-e2e | ✓ AuthController (e2e) > Rate limiting > returns 429 after 5 login requests within 60 seconds

**C21** - Concurrent duplicate email registration maps PostgreSQL unique violation `23505` to generic `400` `BadRequestException` to avoid enumeration (AUTH-08)
Proof: run backend-unit | ✓ AuthService > maps PostgreSQL unique constraint 23505 to BadRequestException on register

---

## Handoff

The feature's live state, written as it happens - a compaction gives no warning.

**Settled mid-build:** none
**Dispatched:** batch-1 (Phases 1-2, T1-T7) at 5549003 (returned); batch-2 (Phase 3, T8-T15) at e490767 (returned); batch-3 (Phase 4, T16-T21) at c3784e6 (returned); verifier at fb9aeca (returned)
**Walked:** End-to-end flow verified via automated NestJS HTTP E2E (`backend/test/auth.e2e-spec.ts`) and Next.js RTL component/action/layout suites covering all 4 user stories (no browser automation tool available in CLI; manual walk steps: start Postgres/Redis via `docker compose up -d`, run `npm run db:push` in `backend/`, start backend + frontend, register at `/register` → auto-login to `/` → dropdown "Meus dados" to `/account` → edit profile/password → "Sair" → login at `/login` → "Excluir conta" with dialog confirmation).

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4

Phase 1:  T1 → T2 → T3 → T4 → T5
Phase 2:  T6 → T7
Phase 3:  T8 → T9 → T10 → T11 → T12 → T13 → T14 → T15
Phase 4:  T16 → T17 → T18 → T19 → T20 → T21
```

---

## Task Granularity Check

| Task | Scope | Status |
| --- | --- | --- |
| T1–T5 | 1 backend file/concern per task (interfaces, provider, DTOs, guard, service) | ✅ Granular |
| T6–T7 | AuthController + module wiring; E2E suite | ✅ Granular |
| T8 | UI primitives install + shadcn/ui wrappers | ✅ Granular |
| T9–T15 | 1 schema/util/Server Action per task | ✅ Granular |
| T16–T21 | 1 UI component / layout group per task | ✅ Granular |

---

## Diagram-Definition Cross-Check

| Task | Depends On (task body) | Diagram Shows | Status |
| --- | --- | --- | --- |
| T1 | None | Phase 1 start | ✅ Match |
| T2 | T1 | T1 → T2 | ✅ Match |
| T3 | T2 | T2 → T3 | ✅ Match |
| T4 | T3 | T3 → T4 | ✅ Match |
| T5 | T4 | T4 → T5 | ✅ Match |
| T6 | T5 | Phase 2 start (after Phase 1) | ✅ Match |
| T7 | T6 | T6 → T7 | ✅ Match |
| T8 | T7 | Phase 3 start (after Phase 2) | ✅ Match |
| T9 | T8 | T8 → T9 | ✅ Match |
| T10 | T9 | T9 → T10 | ✅ Match |
| T11 | T10 | T10 → T11 | ✅ Match |
| T12 | T11 | T11 → T12 | ✅ Match |
| T13 | T12 | T12 → T13 | ✅ Match |
| T14 | T13 | T13 → T14 | ✅ Match |
| T15 | T14 | T14 → T15 | ✅ Match |
| T16 | T15 | Phase 4 start (after Phase 3) | ✅ Match |
| T17 | T16 | T16 → T17 | ✅ Match |
| T18 | T17 | T17 → T18 | ✅ Match |
| T19 | T18 | T18 → T19 | ✅ Match |
| T20 | T19 | T19 → T20 | ✅ Match |
| T21 | T20 | T20 → T21 | ✅ Match |

---

## Test Co-location Validation

| Task | Code Layer Created/Modified | Matrix Requires | Task Says | Status |
| --- | --- | --- | --- | --- |
| T1 | Backend Interfaces | none | none | ✅ OK |
| T2 | Backend Provider | unit | unit | ✅ OK |
| T3 | Backend DTO | unit | unit | ✅ OK |
| T4 | Backend Guard | unit | unit | ✅ OK |
| T5 | Backend Service | unit | unit | ✅ OK |
| T6 | Backend Controller | unit | unit | ✅ OK |
| T7 | Backend HTTP E2E | e2e | e2e | ✅ OK |
| T8 | Frontend UI Primitives | none | none | ✅ OK |
| T9 | Frontend Schemas | unit | unit | ✅ OK |
| T10 | Frontend Session Utils | unit | unit | ✅ OK |
| T11–T15 | Frontend Server Actions | unit | unit | ✅ OK |
| T16–T21 | Frontend Components / Layouts | unit | unit | ✅ OK |
