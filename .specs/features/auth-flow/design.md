# Auth Flow Design

**Spec**: `.specs/features/auth-flow/spec.md`
**Status**: Approved

---

## Architecture Overview

Stateless JWT end-to-end authentication split cleanly between the NestJS REST API (token issuer + resource server) and the Next.js App Router BFF (forms + Server Actions + `httpOnly` cookie session + route guards).

- **NestJS (`backend/src/modules/auth/`):** Exposes `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/me`, and `DELETE /auth/me`. Never sets HTTP cookies. Signs 24h HS256 JWTs (`{ sub: tenant.id, email: tenant.email }`) using `@nestjs/jwt` and `ConfigService.get('JWT_SECRET')`. Protects `/auth/me` routes with `JwtAuthGuard`, which validates the signature/expiration and verifies the `tenants` row still exists.
- **Next.js (`frontend/src/features/auth/` + `frontend/src/app/`):** Renders `/login`, `/register`, protected `/` dashboard, and `/account`. Forms use React Hook Form + Zod with `mode: "onTouched"`. Server Actions call `apiClient` and manage the `access_token` `httpOnly` cookie via `next/headers` `cookies()`. Route groups `(auth)` and `(dashboard)` enforce guest/authenticated redirects in Server Component layouts using `getCurrentTenant()`.

```mermaid
sequenceDiagram
    participant U as Browser
    participant NX as Next.js App Router (BFF)
    participant API as NestJS Auth API
    participant DB as PostgreSQL (Drizzle)

    U->>NX: Submit /register or /login (RHF onTouched)
    NX->>API: POST /auth/register or /auth/login (via apiClient)
    API->>DB: Insert/Query tenants (email lowercase, scrypt hash)
    DB-->>API: Tenant row
    API-->>NX: 201/200 ApiResponse<{ accessToken }> (24h JWT)
    NX->>NX: Set httpOnly cookie access_token (maxAge 86400)
    NX-->>U: Redirect to /

    U->>NX: Request / or /account (with access_token cookie)
    NX->>API: GET /auth/me (Authorization: Bearer <token>)
    API->>API: JwtAuthGuard verifies JWT + tenant existence
    API-->>NX: 200 ApiResponse<TenantProfile>
    NX-->>U: Render Dashboard Shell + UserMenu + Page
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `DRIZZLE_DB` / `DrizzleDb` | `backend/src/infra/database/database.module.ts` | Inject via `@Inject(DRIZZLE_DB)` in `AuthService` and `JwtAuthGuard` |
| `tenants` table | `backend/src/infra/database/schema.ts` | Query/insert/update/delete tenants; FK cascades handle child tables |
| `ApiResponseUtil` | `backend/src/common/utils/response.util.ts` | Wrap every `AuthController` response in `ApiResponse<T>` |
| `AllExceptionsFilter` | `backend/src/common/filters/all-exceptions.filter.ts` | Format NestJS HTTP exceptions (`400`, `401`, `409`, `429`) automatically |
| `EnvConfig` (`JWT_SECRET`, `UPLOAD_DIR`) | `backend/src/common/config/env.config.ts` | Read via `ConfigService<EnvConfig, true>` (already validated fail-fast) |
| `ThrottlerGuard` (global `APP_GUARD`) | `backend/src/app.module.ts` | Apply `@Throttle({ default: { limit: 5, ttl: 60_000 } })` on `register` and `login` |
| `apiClient` | `frontend/src/lib/api-client.ts` | Send all backend HTTP calls from Server Actions and `getCurrentTenant()` |
| `ApiResponse<T>` | `frontend/src/types/api.ts` | Type all backend responses in frontend actions and session helper |
| `Button` + `cn` + Light Mode CSS tokens | `frontend/src/components/ui/button.tsx`, `frontend/src/lib/utils.ts`, `frontend/src/app/globals.css` | Style all auth screens with `--primary` (`#22c55e`) semantic tokens |

### Integration Points

| System | Integration Method |
| --- | --- |
| NestJS `AppModule` | Import `AuthModule` so `/auth/*` routes and exported `JwtAuthGuard` are available app-wide |
| Next.js App Router | Replace starter `src/app/page.tsx` with route groups `(auth)` (`/login`, `/register`) and `(dashboard)` (`/`, `/account`) |

---

## Components

### Backend: `PasswordProvider`

- **Purpose**: Hash and verify tenant passwords using Node `crypto.scrypt` with random 16-byte salts and constant-time comparison.
- **Location**: `backend/src/modules/auth/providers/password.provider.ts`
- **Interfaces**:
  - `hash(plainPassword: string): Promise<string>` - returns `<saltHex>:<derivedKeyHex>`
  - `verify(plainPassword: string, storedHash: string): Promise<boolean>` - constant-time verification
- **Dependencies**: `node:crypto`
- **Reuses**: None (leaf provider)

### Backend: `AuthDto` (`RegisterDto`, `LoginDto`, `UpdateMeDto`)

- **Purpose**: Validate incoming auth payloads via NestJS global `ValidationPipe` with `@MaxLength` bounds on every string.
- **Location**: `backend/src/modules/auth/dto/auth.dto.ts`
- **Interfaces**:
  - `RegisterDto`: `name` (`1..120`), `email` (`@IsEmail`, `@MaxLength(255)`), `password` (`8..128`)
  - `LoginDto`: `email` (`@IsEmail`, `@MaxLength(255)`), `password` (`1..128`)
  - `UpdateMeDto`: `name` (`1..120`), `email` (`@IsEmail`, `@MaxLength(255)`), optional `currentPassword` (`@MaxLength(128)`), optional `newPassword` (`8..128`)
- **Dependencies**: `class-validator`
- **Reuses**: Global `ValidationPipe` in `backend/src/main.ts`

### Backend: `JwtAuthGuard` & `@CurrentTenant()`

- **Purpose**: Verify `Authorization: Bearer <token>`, confirm the tenant still exists in `tenants`, and attach `AuthenticatedTenant` (`{ id, email }`) to the request.
- **Location**: `backend/src/modules/auth/guards/jwt-auth.guard.ts`
- **Interfaces**:
  - `canActivate(context: ExecutionContext): Promise<boolean>` - throws `UnauthorizedException` on missing/invalid/expired token or deleted tenant
  - `CurrentTenant` parameter decorator - extracts `request.tenant`
- **Dependencies**: `JwtService`, `DRIZZLE_DB`
- **Reuses**: `tenants` schema

### Backend: `AuthService`

- **Purpose**: Execute tenant registration, login, profile lookup, profile/password update, and account deletion with disk cleanup.
- **Location**: `backend/src/modules/auth/auth.service.ts`
- **Interfaces**:
  - `register(dto: RegisterDto): Promise<AuthTokenPayload>`
  - `login(dto: LoginDto): Promise<AuthTokenPayload>`
  - `getMe(tenantId: string): Promise<TenantProfile>`
  - `updateMe(tenantId: string, dto: UpdateMeDto): Promise<TenantProfile>`
  - `deleteMe(tenantId: string): Promise<DeleteAccountResult>`
- **Dependencies**: `DRIZZLE_DB`, `JwtService`, `PasswordProvider`, `ConfigService<EnvConfig, true>`
- **Reuses**: `tenants` table, `EnvConfig.UPLOAD_DIR`

### Backend: `AuthController` & `AuthModule`

- **Purpose**: Expose `/auth` HTTP endpoints wrapped in `ApiResponseUtil.success` with strict `@Throttle` on `register` and `login`, and wire `JwtModule.registerAsync`.
- **Location**: `backend/src/modules/auth/auth.controller.ts` & `backend/src/modules/auth/auth.module.ts`
- **Interfaces**:
  - `POST /auth/register` (`201`, throttle 5/60s)
  - `POST /auth/login` (`200`, throttle 5/60s)
  - `GET /auth/me` (`200`, `JwtAuthGuard`)
  - `PUT /auth/me` (`200`, `JwtAuthGuard`)
  - `DELETE /auth/me` (`200`, `JwtAuthGuard`)
- **Dependencies**: `AuthService`, `JwtAuthGuard`
- **Reuses**: `ApiResponseUtil`, global `ThrottlerGuard`

### Frontend: Session & Server Actions

- **Purpose**: Manage the `access_token` `httpOnly` cookie in Next.js and execute auth mutations against NestJS via `apiClient`.
- **Location**:
  - `frontend/src/features/auth/utils/session.ts` (`setAuthCookie`, `clearAuthCookie`, `getAuthToken`, `getCurrentTenant`)
  - `frontend/src/features/auth/actions/login-action.ts`
  - `frontend/src/features/auth/actions/register-action.ts`
  - `frontend/src/features/auth/actions/logout-action.ts`
  - `frontend/src/features/auth/actions/update-account-action.ts`
  - `frontend/src/features/auth/actions/delete-account-action.ts`
- **Dependencies**: `next/headers`, `next/navigation`, `next/cache`, `@/lib/api-client`, `@/features/auth/schemas/auth-schemas`
- **Reuses**: `apiClient`, `ApiResponse<T>`

### Frontend: Auth Forms, Dashboard Shell & Account Page

- **Purpose**: Provide Light Mode shadcn/ui screens for `/login`, `/register`, protected dashboard `/`, user dropdown (`UserMenu`), and `/account` (`AccountForm` + `DeleteAccountDialog`).
- **Location**:
  - `frontend/src/features/auth/components/login-form.tsx`
  - `frontend/src/features/auth/components/register-form.tsx`
  - `frontend/src/features/auth/components/user-menu.tsx`
  - `frontend/src/features/auth/components/account-form.tsx`
  - `frontend/src/features/auth/components/delete-account-dialog.tsx`
  - `frontend/src/app/(auth)/layout.tsx`, `login/page.tsx`, `register/page.tsx`
  - `frontend/src/app/(dashboard)/layout.tsx`, `page.tsx`, `account/page.tsx`
- **Dependencies**: `react-hook-form`, `@hookform/resolvers/zod`, `lucide-react`, `@/components/ui/*`
- **Reuses**: `Button`, `cn()`, `--primary` theme tokens

---

## Data Models

### Backend & Frontend Shared Contracts

```typescript
export interface AuthTokenPayload {
  accessToken: string;
}

export interface TenantProfile {
  id: string;
  name: string;
  email: string;
  publicKey: string;
  createdAt: string;
}

export interface DeleteAccountResult {
  deleted: true;
}

export interface ActionResult<T = null> {
  success: boolean;
  message: string;
  data?: T;
}
```

**Relationships**: Maps directly to `tenants` table in `backend/src/infra/database/schema.ts`. Deleting a `tenants` row cascades to `allowed_origins`, `documents`, `document_chunks`, `conversations`, `messages`, and `notifications`.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Duplicate email on register or `PUT /auth/me` (pre-check or Postgres `23505`) | `AuthService` throws `ConflictException('E-mail já cadastrado')` (409) | Inline form alert displays `"E-mail já cadastrado"` |
| Invalid email or password on login | `AuthService` throws `UnauthorizedException('Credenciais inválidas')` (401) | Inline form alert displays `"Credenciais inválidas"` |
| `PUT /auth/me` sends `newPassword` without `currentPassword` | `AuthService` throws `BadRequestException('Senha atual é obrigatória para alterar a senha')` (400) | Inline form alert displays message; record unchanged |
| `PUT /auth/me` sends wrong `currentPassword` | `AuthService` throws `UnauthorizedException('Senha atual incorreta')` (401) | Inline form alert displays `"Senha atual incorreta"`; record unchanged |
| Expired/invalid JWT or deleted tenant on `/auth/me` | `JwtAuthGuard` throws `UnauthorizedException` (401) | `(dashboard)/layout.tsx` redirects to `/login` |
| Backend unreachable / network error in Server Action | Server Action catches `fetch` error and returns `{ success: false, message: 'Não foi possível conectar ao servidor. Tente novamente.' }` | Form displays error banner without crashing |
| Rate limit exceeded on `/auth/login` or `/auth/register` | Global `ThrottlerGuard` returns `429` | Form displays rate-limit error message |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| Duplicate `/` route conflict | `frontend/src/app/page.tsx:1` | Next.js build fails if both `src/app/page.tsx` and `src/app/(dashboard)/page.tsx` exist | Remove `frontend/src/app/page.tsx` in T19 when introducing `(dashboard)/page.tsx` |
| `next/navigation` `redirect()` throws `NEXT_REDIRECT` | Frontend Server Actions | Catching all errors around `redirect()` swallows the redirect and returns a failure state | Call `redirect()` outside `try/catch` blocks after cookie mutation succeeds |
| `frontend/src/lib/env.ts` validates env vars at module import | `frontend/src/lib/env.ts:36` | Frontend Vitest tests or `next build` without `.env` throw on import | Pass `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_APP_URL` in test setup / build gate command |
| `AllExceptionsFilter` exposes raw `Error.message` for unexpected errors | `backend/src/common/filters/all-exceptions.filter.ts:41-43` | Postgres unique constraint error (`23505`) would leak raw DB text as `500` if uncaught | Explicitly catch Postgres error code `23505` (and `error.cause?.code === '23505'`) in `AuthService` and rethrow `ConflictException('E-mail já cadastrado')` |
| `@nestjs/throttler` in-memory storage across tests | `backend/src/app.module.ts:17-25` | E2E tests hitting `/auth/login` and `/auth/register` >5 times from `127.0.0.1` will trigger `429` | Isolate the rate-limit test in its own `TestingModule` instance or dedicated `describe` block in `auth.e2e-spec.ts` |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| JWT library | `@nestjs/jwt` (`JwtModule.registerAsync`) | Official NestJS DI integration with `ConfigService` (`JWT_SECRET`, `expiresIn: '24h'`) |
| Password KDF | Node `crypto.scrypt` (`N=16384, r=8, p=1`, 64-byte key, 16-byte random salt) | Memory-hard, built into Node 22, zero native compilation risk (`AD-003`) |
| `publicKey` format | `pk_${crypto.randomBytes(16).toString('hex')}` | 128-bit URL-safe unique identifier suitable for `data-tenant-key` in `widget.js` |
| Route protection layer | Server Component layouts (`(dashboard)/layout.tsx` & `(auth)/layout.tsx`) calling `getCurrentTenant()` | Validates JWT against real backend `GET /auth/me` (catching expired tokens and deleted tenants), avoiding duplicated secret in Next.js |
| Backend E2E test DB | Mock `DRIZZLE_DB` provider in `auth.e2e-spec.ts` | Exercises full NestJS HTTP stack (`ValidationPipe`, `AllExceptionsFilter`, `ThrottlerGuard`, `JwtAuthGuard`, `AuthController`, `AuthService`, `PasswordProvider`) deterministically without requiring Docker Postgres during unit/CI gates |
