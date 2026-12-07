# Widget Config Design

**Spec**: `.specs/features/widget-config/spec.md`
**Context**: `.specs/features/widget-config/context.md`
**Status**: Approved

---

## Architecture Overview

The feature adds a NestJS `TenantsModule` for authenticated widget configuration and `allowed_origins` CRUD, plus a Next.js `/widget` dashboard route following the project's established `documents` and `auth` patterns (Server Component read → Client Components → Server Actions → `apiClient` → NestJS).

```mermaid
sequenceDiagram
    participant U as Tenant Browser
    participant P as Next.js /widget (RSC + Client)
    participant A as Server Actions
    participant N as NestJS TenantsController
    participant S as TenantsService
    participant DB as PostgreSQL (tenants, allowed_origins)

    U->>P: GET /widget
    P->>N: GET /tenants/widget (Bearer JWT from httpOnly cookie)
    N->>S: getWidgetConfig(tenantId)
    S->>DB: SELECT publicKey + SELECT allowed_origins ORDER BY createdAt DESC
    DB-->>S: publicKey, rows
    S-->>N: WidgetConfigView
    N-->>P: 200 ApiResponse<WidgetConfigView>
    P-->>U: Render Snippet, AllowedOrigins, Static Preview

    U->>P: Submit origin in AddOriginForm
    P->>A: addAllowedOriginAction({ origin })
    A->>N: POST /tenants/allowed-origins
    N->>S: addAllowedOrigin(tenantId, origin)
    S->>DB: COUNT + INSERT allowed_origins
    DB-->>S: Created row (or 23505 unique violation)
    S-->>N: AllowedOriginView (or 400 / 409)
    N-->>A: 201 / 400 / 409 ApiResponse
    A-->>P: ActionResponse<AllowedOrigin>
    P-->>U: Prepend origin + success feedback (or show error)

    U->>P: Confirm removal in DeleteOriginDialog
    P->>A: deleteAllowedOriginAction(id)
    A->>N: DELETE /tenants/allowed-origins/:id
    N->>S: removeAllowedOrigin(tenantId, id)
    S->>DB: DELETE WHERE id = :id AND tenant_id = :tenantId
    DB-->>S: Deleted row (or empty -> 404)
    S-->>N: { deleted: true }
    N-->>A: 200 ApiResponse
    A-->>P: ActionResponse<DeleteAllowedOriginResult>
    P-->>U: Remove row + success feedback
```

Active project decisions respected:
- **AD-001 & AD-002:** Global `JwtAuthGuard` verifies the 24h Bearer JWT and confirms the tenant exists before attaching `request.tenant`; `tenantId` is read exclusively via `@CurrentTenant()`.
- **AD-005 pattern:** All dashboard mutations go Browser → Server Action → `apiClient` → NestJS because `access_token` lives in an `httpOnly` cookie.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `tenants`, `allowedOrigins` schema | `backend/src/infra/database/schema.ts` | Query `tenants.publicKey` and CRUD `allowedOrigins` directly (unique index `allowed_origins_tenant_origin_idx` already exists) |
| `DRIZZLE_DB`, `DrizzleDb` | `backend/src/infra/database/database.module.ts` | Inject into `TenantsService` |
| `@CurrentTenant()` | `backend/src/modules/auth/decorators/current-tenant.decorator.ts` | Extract `AuthenticatedTenant` on every `TenantsController` route |
| `ApiResponseUtil` | `backend/src/common/utils/api-response.util.ts` | Wrap every controller response in `ApiResponse<T>` |
| `apiClient` | `frontend/src/lib/api-client.ts` | Execute `GET /tenants/widget`, `POST /tenants/allowed-origins`, `DELETE /tenants/allowed-origins/:id` |
| `env` | `frontend/src/lib/env.ts` | Read validated `env.NEXT_PUBLIC_APP_URL` to build the `<script>` snippet |
| `Button`, `Input`, `Label`, `Card`, `Badge`, `Dialog` | `frontend/src/components/ui/*` | Compose `/widget` cards, form, confirmation dialog, and static preview |
| `Sidebar` | `frontend/src/components/layout/sidebar.tsx` | Already links to `/widget` — no sidebar edits required |

### Integration Points

| System | Integration Method |
| --- | --- |
| `AppModule` | Import `TenantsModule`; global `JwtAuthGuard` and `ThrottlerGuard` automatically protect all `/tenants/*` routes |
| PostgreSQL (`allowed_origins`) | Existing table with FK `tenant_id -> tenants(id) ON DELETE CASCADE` and unique index `(tenant_id, origin)` |
| `(dashboard)/layout.tsx` | Existing auth guard automatically redirects unauthenticated requests to `/widget` to `/login` |

---

## Components

### Backend: `origin-validator`

- **Purpose**: Pure validation and normalization of allowed origin strings (`http(s)://host[:port]`).
- **Location**: `backend/src/modules/tenants/utils/origin-validator.ts`
- **Interfaces**:
  - `MAX_ALLOWED_ORIGINS = 20`
  - `MAX_ORIGIN_LENGTH = 255`
  - `INVALID_ORIGIN_MESSAGE = 'Informe uma origem válida (ex: https://seusite.com).'`
  - `normalizeAllowedOrigin(raw: string): string | null` - trims input, rejects empty, `> 255` chars, non-`http:`/`https:`, wildcards `*`, credentials, query, hash, or path other than `''` or `'/'`; returns `url.origin` (lowercased scheme/host, no trailing slash, default ports removed).
- **Dependencies**: None (Node built-in `URL`).
- **Reuses**: Pure `utils/` convention from `backend/AGENTS.md`.

### Backend: `TenantsService`

- **Purpose**: Reads tenant widget config (`publicKey` + `allowedOrigins`) and manages `allowed_origins` with strict `tenantId` isolation, max-20 cap, and duplicate handling.
- **Location**: `backend/src/modules/tenants/tenants.service.ts`
- **Interfaces**:
  - `getWidgetConfig(tenantId: string): Promise<WidgetConfigView>`
  - `addAllowedOrigin(tenantId: string, rawOrigin: string): Promise<AllowedOriginView>`
  - `removeAllowedOrigin(tenantId: string, originId: string): Promise<DeleteAllowedOriginResult>`
- **Dependencies**: `DRIZZLE_DB`, `origin-validator`.
- **Reuses**: Drizzle query and error-handling patterns from `DocumentsService` and `AuthService`.

### Backend: `TenantsController` & `TenantsModule`

- **Purpose**: Exposes authenticated `/tenants/widget`, `/tenants/allowed-origins`, and `/tenants/allowed-origins/:id` routes wrapped in `ApiResponse<T>`.
- **Location**: `backend/src/modules/tenants/tenants.controller.ts`, `backend/src/modules/tenants/tenants.module.ts`
- **Interfaces**:
  - `GET /tenants/widget` → `200 ApiResponse<WidgetConfigView>`
  - `POST /tenants/allowed-origins` → `201 ApiResponse<AllowedOriginView>`
  - `DELETE /tenants/allowed-origins/:id` (`ParseUUIDPipe`) → `200 ApiResponse<DeleteAllowedOriginResult>`
- **Dependencies**: `TenantsService`, `ApiResponseUtil`, `@CurrentTenant()`.
- **Reuses**: Controller structure from `DocumentsController`.

### Frontend: Widget Data Layer (`features/widget/`)

- **Purpose**: Typed contracts, snippet builder, origin Zod schema, server-side read service, and mutation Server Actions.
- **Location**:
  - `frontend/src/features/widget/types/index.ts`
  - `frontend/src/features/widget/utils/widget-snippet.ts` (`buildWidgetSnippet`, `normalizeOriginInput`)
  - `frontend/src/features/widget/schemas/allowed-origin-schema.ts`
  - `frontend/src/features/widget/services/get-widget-config.ts`
  - `frontend/src/features/widget/actions/add-allowed-origin-action.ts`
  - `frontend/src/features/widget/actions/delete-allowed-origin-action.ts`
- **Dependencies**: `apiClient`, `zod`, `next/cache` (`revalidatePath`).
- **Reuses**: Feature structure from `frontend/src/features/documents/`.

### Frontend: `/widget` UI Components

- **Purpose**: Composable client components for snippet copy, origin CRUD with delete confirmation, and static visual widget preview, assembled by the `/widget` Server Component page.
- **Location**:
  - `frontend/src/features/widget/components/widget-snippet-card.tsx`
  - `frontend/src/features/widget/components/add-origin-form.tsx`
  - `frontend/src/features/widget/components/delete-origin-dialog.tsx`
  - `frontend/src/features/widget/components/allowed-origins-section.tsx`
  - `frontend/src/features/widget/components/widget-preview-card.tsx`
  - `frontend/src/app/(dashboard)/widget/page.tsx` & `loading.tsx`
- **Dependencies**: `react-hook-form`, `@hookform/resolvers/zod`, `lucide-react`, `@/components/ui/*`, `@/lib/env`.
- **Reuses**: Dialog and form patterns from `frontend/src/features/documents/components/`.

---

## Data Models

### Backend & Frontend Contracts

```typescript
export interface AllowedOriginView {
  id: string;
  origin: string;
  createdAt: Date; // ISO string in frontend AllowedOrigin type
}

export interface WidgetConfigView {
  publicKey: string;
  allowedOrigins: AllowedOriginView[];
}

export interface DeleteAllowedOriginResult {
  deleted: true;
}
```

**Relationships**: Uses existing `tenants` (1) → `allowed_origins` (0..20) tables in `backend/src/infra/database/schema.ts`. No schema migration is required.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Invalid origin format (wildcard, path, query, non-http(s), empty, >255) | Client Zod validation blocks submit; backend `normalizeAllowedOrigin` throws `BadRequestException` (`400`) | Shows `"Informe uma origem válida (ex: https://seusite.com)."` under input or as error banner |
| Duplicate origin for same tenant (or concurrent PG `23505`) | Backend throws `ConflictException` (`409`) | Shows `"Este domínio já está cadastrado."` and keeps typed input |
| Tenant already has 20 allowed origins | Backend throws `BadRequestException` (`400`) | Shows `"Limite máximo de 20 domínios atingido."` and keeps typed input |
| Delete non-existent or foreign tenant's origin | Backend throws `NotFoundException` (`404`) | Shows `"Origem não encontrada."` in dialog/section |
| Invalid UUID on `DELETE /tenants/allowed-origins/:id` | NestJS `ParseUUIDPipe` throws `400` | Standardized `ApiResponse` error |
| Unauthenticated request to `/tenants/*` | Global `JwtAuthGuard` throws `401` | Dashboard redirects to `/login` |
| Clipboard API unavailable or rejected | `try/catch` around `navigator.clipboard.writeText` | Shows `"Não foi possível copiar o código."` without showing `"Copiado!"` |
| Initial `GET /tenants/widget` fails on `/widget` | Page renders error card instead of snippet/forms | Shows backend/connection error message clearly |

---

## Risks & Concerns

| Concern | Location | Impact | Mitigation |
| --- | --- | --- | --- |
| Concurrent duplicate `POST /tenants/allowed-origins` requests could pass an application-level existence check simultaneously | `backend/src/modules/tenants/tenants.service.ts` | Unhandled PostgreSQL `23505` error returning `500` instead of `409` | Catch PostgreSQL unique-violation error code (`23505`, including Drizzle `cause.code`) and throw `ConflictException('Este domínio já está cadastrado.')` |
| `new URL('https://example.com/path')` succeeds in JS without throwing, which would silently accept paths if not explicitly checked | `backend/src/modules/tenants/utils/origin-validator.ts` | Invalid origins with paths/queries/hashes could be stored | Explicitly verify `url.pathname === '' || url.pathname === '/'`, `url.search === ''`, `url.hash === ''`, `url.username === ''`, `url.password === ''`, and `!url.hostname.includes('*')`, and reject raw strings containing `?` or `#` |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| No DB migration needed | Reuse existing `tenants.publicKey` and `allowed_origins` table/index | Already created in initial Drizzle schema with `(tenantId, origin)` unique index and cascade delete |
| Shared validation rules between frontend and backend | Mirror the exact `normalizeAllowedOrigin` rules in `frontend/src/features/widget/utils/widget-snippet.ts` | Monorepo has separate `backend/` and `frontend/` packages with no shared workspace package; mirroring a 25-line pure function avoids premature monorepo build tooling |
| `POST /tenants/allowed-origins` returns the created row | Return `{ id, origin, createdAt }` (`201`) | Lets the UI prepend the normalized origin immediately and call `revalidatePath('/widget')` without extra round-trips |
