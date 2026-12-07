# Widget Config Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/widget-config/design.md`
**Status**: Done
**Approved**: 2026-12-07 - user: "sim"
**Build**: `cd backend && npm run build && npm run lint; cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint`
**Run backend-unit**: `cd backend && npx vitest run src/modules/tenants --reporter=verbose`
**Run backend-e2e**: `cd backend && npx vitest run --config ./vitest.config.e2e.ts test/tenants.e2e-spec.ts --reporter=verbose`
**Run frontend-unit**: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npx vitest run src/features/widget "src/app/(dashboard)/widget" --reporter=verbose`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `backend/AGENTS.md` (rule 10), `frontend/AGENTS.md` (rule 16), `backend/vitest.config.ts`, `backend/vitest.config.e2e.ts`, `frontend/vitest.config.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Backend interfaces / simple DTO / module wiring | none | Build & lint gate only | `backend/src/modules/tenants/{interfaces,dto}/*.ts`, `*.module.ts` | `cd backend && npm run build && npm run lint` |
| Backend origin validator / `TenantsService` | unit | All branches; 1:1 to spec ACs; normalization, 20-limit, 409 duplicate & PG `23505`, `tenantId` isolation | `backend/src/modules/tenants/**/*.spec.ts` | `cd backend && npm test` |
| Backend HTTP E2E | e2e | Every `/tenants/*` route: happy + validation `400` + `401` + `404` cross-tenant + `409` duplicate + `400` non-UUID + cross-tenant same origin | `backend/test/tenants.e2e-spec.ts` | `cd backend && npm run test:e2e` |
| Frontend types / static `loading.tsx` | none | Build & lint gate only | `frontend/src/features/widget/types/*.ts`, `frontend/src/app/(dashboard)/widget/loading.tsx` | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint` |
| Frontend utils / schemas / services / actions / client components / page | unit | Every rule and message; clipboard success & failure; dialog confirm/cancel; preview toggle with zero fetch calls; page error state | `frontend/src/features/widget/**/*.spec.{ts,tsx}`, `frontend/src/app/(dashboard)/widget/*.spec.tsx` | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick (Backend) | Backend unit-tested tasks | `cd backend && npm test` |
| Full (Backend) | Backend E2E tasks | `cd backend && npm test && npm run test:e2e` |
| Quick (Frontend) | Frontend unit-tested tasks | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |
| Build | Interface/DTO/types/loading tasks and phase ends | `cd backend && npm run build && npm run lint && npm test && npm run test:e2e && cd ../frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |

---

## Execution Plan

Phases run in order; tasks within a phase run in order.

### Phase 1: Backend tenants API

```
T1 → T2 → T3 → T4 → T5
```

### Phase 2: Frontend widget data layer

```
T6 → T7 → T8 → T9 → T10 → T11
```

### Phase 3: Frontend /widget UI

```
T12 → T13 → T14 → T15 → T16 → T17 → T18
```

---

## Task Breakdown

### T1: Create tenant widget interfaces

**What**: Define `AllowedOriginView`, `WidgetConfigView`, and `DeleteAllowedOriginResult` domain contracts.
**Where**: `backend/src/modules/tenants/interfaces/tenant-widget.interface.ts`
**Depends on**: None
**Reuses**: `backend/src/modules/documents/interfaces/document.interface.ts` style
**Requirement**: WIDGET-01, WIDGET-02

**Done when**:

- [x] `AllowedOriginView` has only `id`, `origin`, `createdAt` (no `tenantId`)
- [x] `WidgetConfigView` has `publicKey` and `allowedOrigins: AllowedOriginView[]`
- [x] `DeleteAllowedOriginResult` has `{ deleted: true }`
- [x] Gate passes: `cd backend && npm run build && npm run lint`

**Tests**: none
**Gate**: build
**Commit**: `feat(tenants): add widget config and allowed origin interfaces`

---

### T2: Implement origin validator and normalizer

**What**: Pure `normalizeAllowedOrigin(raw)` plus `MAX_ALLOWED_ORIGINS = 20`, `MAX_ORIGIN_LENGTH = 255`, and `INVALID_ORIGIN_MESSAGE`, enforcing exact `http(s)://host[:port]` origins without wildcards, paths, queries, hashes, or credentials.
**Where**: `backend/src/modules/tenants/utils/origin-validator.ts`
**Depends on**: T1
**Reuses**: `backend/src/modules/documents/utils/document-file.validator.ts` convention
**Requirement**: WIDGET-02

**Done when**:

- [x] Trims and normalizes valid `http://` and `https://` origins (`HTTPS://App.Example.COM:443/` → `https://app.example.com`, `http://localhost:3000/` → `http://localhost:3000`)
- [x] Returns `null` for empty, `> 255` chars, `ftp://`/`javascript:`, wildcards `*`, paths (`/blog`), query (`?a=1`), hash (`#top`), and credentials (`user:pass@`)
- [x] Unit tests in `origin-validator.spec.ts` pass (≥ 8)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(tenants): add allowed origin validator and normalizer`

---

### T3: Create CreateAllowedOriginDto

**What**: DTO with `origin` validated by `@IsString()`, `@IsNotEmpty()`, and `@MaxLength(255)`.
**Where**: `backend/src/modules/tenants/dto/create-allowed-origin.dto.ts`
**Depends on**: T2
**Reuses**: `backend/src/modules/auth/dto/login.dto.ts` convention
**Requirement**: WIDGET-02

**Done when**:

- [x] `CreateAllowedOriginDto` enforces string, non-empty, and `@MaxLength(255)`
- [x] Gate passes: `cd backend && npm run build && npm run lint`

**Tests**: none
**Gate**: build
**Commit**: `feat(tenants): add create allowed origin DTO`

---

### T4: Implement TenantsService

**What**: `getWidgetConfig`, `addAllowedOrigin`, and `removeAllowedOrigin` querying `tenants` and `allowed_origins` with strict `tenantId` filtering, `createdAt DESC` ordering, 20-origin limit, duplicate check + PG `23505` → `409`, and `404` on missing/foreign ID.
**Where**: `backend/src/modules/tenants/tenants.service.ts`
**Depends on**: T3
**Reuses**: `DRIZZLE_DB`, `createDbMock` pattern from `documents.service.spec.ts`
**Requirement**: WIDGET-01, WIDGET-02

**Done when**:

- [x] `getWidgetConfig` returns `{ publicKey, allowedOrigins }` ordered by `createdAt DESC` without `tenantId`
- [x] `addAllowedOrigin` validates/normalizes (`400`), checks 20-item cap (`400` "Limite máximo de 20 domínios atingido."), handles duplicate & PG `23505` (`409` "Este domínio já está cadastrado."), and inserts for `tenantId`
- [x] `removeAllowedOrigin` deletes matching `(id, tenantId)` returning `{ deleted: true }` or throws `404` ("Origem não encontrada.")
- [x] Unit tests in `tenants.service.spec.ts` pass (≥ 10)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(tenants): implement widget config and allowed origins service`

---

### T5: Implement TenantsController, TenantsModule, AppModule wiring and E2E tests

**What**: `GET /tenants/widget`, `POST /tenants/allowed-origins`, `DELETE /tenants/allowed-origins/:id` (`ParseUUIDPipe`) wrapped in `ApiResponseUtil.success`, registered in `TenantsModule` and `AppModule`, with full HTTP E2E suite.
**Where**: `backend/src/modules/tenants/tenants.controller.ts`, `backend/src/modules/tenants/tenants.module.ts`, `backend/src/app.module.ts`, `backend/test/tenants.e2e-spec.ts`
**Depends on**: T4
**Reuses**: `backend/src/modules/documents/documents.controller.ts`, `backend/test/documents.e2e-spec.ts`
**Requirement**: WIDGET-01, WIDGET-02

**Done when**:

- [x] `GET /tenants/widget` returns `200` with `publicKey` and tenant-scoped `allowedOrigins` newest first; `401` without JWT
- [x] `POST /tenants/allowed-origins` covers `201` normalized origin, `400` invalid formats & >20 limit, `409` same-tenant duplicate, cross-tenant same origin allowed, and `401` without JWT
- [x] `DELETE /tenants/allowed-origins/:id` covers `200`, `400` invalid UUID, `404` unknown/foreign tenant ID, and `401` without JWT
- [x] E2E tests in `test/tenants.e2e-spec.ts` pass (≥ 12)
- [x] Gate passes: `cd backend && npm run build && npm run lint && npm test && npm run test:e2e`

**Tests**: e2e
**Gate**: full
**Commit**: `feat(tenants): add widget config endpoints and e2e tests`

---

### T6: Create frontend widget types

**What**: Define `AllowedOrigin`, `WidgetConfig`, and `DeleteAllowedOriginResult` TypeScript types.
**Where**: `frontend/src/features/widget/types/index.ts`
**Depends on**: None
**Reuses**: `frontend/src/features/documents/types/index.ts` style
**Requirement**: WIDGET-01, WIDGET-02

**Done when**:

- [x] Types match backend `WidgetConfigView`, `AllowedOriginView`, and `DeleteAllowedOriginResult` (dates as ISO strings)
- [x] Gate passes: frontend build + lint

**Tests**: none
**Gate**: build
**Commit**: `feat(widget): add frontend widget config types`

---

### T7: Implement widget snippet builder and origin helper

**What**: Pure `buildWidgetSnippet(appUrl, publicKey)` (strips trailing slashes from `appUrl`) and `normalizeOriginInput(raw)` mirroring the backend origin rules.
**Where**: `frontend/src/features/widget/utils/widget-snippet.ts`
**Depends on**: T6
**Reuses**: `backend/src/modules/tenants/utils/origin-validator.ts` rules
**Requirement**: WIDGET-01, WIDGET-02

**Done when**:

- [x] `buildWidgetSnippet` outputs `<script src="<appUrl>/widget.js" data-tenant-key="<publicKey>" async></script>` without double slashes
- [x] `normalizeOriginInput` matches backend rules (accepts valid `http(s)` origins, rejects wildcards/paths/queries/hashes/credentials/non-http(s)/>255)
- [x] Unit tests in `widget-snippet.spec.ts` pass (≥ 7)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add snippet builder and origin normalization helpers`

---

### T8: Implement allowed-origin Zod schema

**What**: Zod schema for the add-origin form using `normalizeOriginInput` with message `"Informe uma origem válida (ex: https://seusite.com)."`.
**Where**: `frontend/src/features/widget/schemas/allowed-origin-schema.ts`
**Depends on**: T7
**Reuses**: `frontend/src/features/documents/schemas/document-files-schema.ts` style
**Requirement**: WIDGET-02

**Done when**:

- [x] Accepts valid `http://` and `https://` origins (with optional trailing slash/uppercase/spaces)
- [x] Rejects invalid origins (empty, path, wildcard, non-http(s), >255) with `"Informe uma origem válida (ex: https://seusite.com)."`
- [x] Unit tests in `allowed-origin-schema.spec.ts` pass (≥ 5)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add zod schema for allowed origins form`

---

### T9: Implement getWidgetConfig service

**What**: Server-side `getWidgetConfig()` calling `apiClient<WidgetConfig>('/tenants/widget', { method: 'GET', cache: 'no-store' })`.
**Where**: `frontend/src/features/widget/services/get-widget-config.ts`
**Depends on**: T8
**Reuses**: `frontend/src/features/documents/services/get-documents.ts`
**Requirement**: WIDGET-01

**Done when**:

- [x] Calls `apiClient` with `/tenants/widget`, `GET`, `cache: 'no-store'` and returns `ApiResponse<WidgetConfig>`
- [x] Unit tests in `get-widget-config.spec.ts` pass (≥ 2)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add server-side getWidgetConfig service`

---

### T10: Implement addAllowedOriginAction

**What**: Server Action validating `{ origin }` via `allowedOriginSchema`, calling `POST /tenants/allowed-origins`, revalidating `/widget`, and returning `ActionResponse<AllowedOrigin>`.
**Where**: `frontend/src/features/widget/actions/add-allowed-origin-action.ts`
**Depends on**: T9
**Reuses**: `frontend/src/features/documents/actions/upload-documents-action.ts` pattern
**Requirement**: WIDGET-02

**Done when**:

- [x] Rejects invalid origin locally without calling `apiClient`
- [x] Calls `POST /tenants/allowed-origins`, calls `revalidatePath('/widget')` on success, and propagates backend error message on failure
- [x] Unit tests in `add-allowed-origin-action.spec.ts` pass (≥ 3)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add server action to register allowed origin`

---

### T11: Implement deleteAllowedOriginAction

**What**: Server Action calling `DELETE /tenants/allowed-origins/:id`, revalidating `/widget`, and returning `ActionResponse<DeleteAllowedOriginResult>`.
**Where**: `frontend/src/features/widget/actions/delete-allowed-origin-action.ts`
**Depends on**: T10
**Reuses**: `frontend/src/features/documents/actions/delete-document-action.ts`
**Requirement**: WIDGET-02

**Done when**:

- [x] Calls `DELETE /tenants/allowed-origins/<id>`, calls `revalidatePath('/widget')` on success, and returns backend error on failure
- [x] Unit tests in `delete-allowed-origin-action.spec.ts` pass (≥ 2)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add server action to delete allowed origin`

---

### T12: Implement WidgetSnippetCard component

**What**: Client component rendering read-only `publicKey`, horizontally scrollable `<script>` snippet, and "Copiar código" button with 2-second `"Copiado!"` state and `"Não foi possível copiar o código."` failure message.
**Where**: `frontend/src/features/widget/components/widget-snippet-card.tsx`
**Depends on**: None
**Reuses**: `Card`, `Button`, `buildWidgetSnippet`
**Requirement**: WIDGET-01

**Done when**:

- [x] Displays `publicKey` (read-only) and exact `<script>` snippet inside an `overflow-x-auto` code block
- [x] Clicking "Copiar código" copies snippet and displays `"Copiado!"` for at least 2 seconds
- [x] Rejected clipboard copy shows `"Não foi possível copiar o código."` and never `"Copiado!"`
- [x] Unit tests in `widget-snippet-card.spec.tsx` pass (≥ 4)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add snippet card with clipboard copy feedback`

---

### T13: Implement AddOriginForm component

**What**: Client form using React Hook Form + Zod (`mode: "onTouched"`), submitting via `addAllowedOriginAction`, showing `"Adicionando..."` while pending, clearing input + showing `"Domínio adicionado com sucesso."` on success, and preserving input + showing backend message on failure.
**Where**: `frontend/src/features/widget/components/add-origin-form.tsx`
**Depends on**: T12
**Reuses**: `Input`, `Button`, `Label`, `allowedOriginSchema`, `addAllowedOriginAction`
**Requirement**: WIDGET-02

**Done when**:

- [x] Invalid input shows `"Informe uma origem válida (ex: https://seusite.com)."` under input without calling action
- [x] Pending state disables submit button and shows `"Adicionando..."`
- [x] Success clears input, calls `onAdded(origin)`, and shows `"Domínio adicionado com sucesso."`
- [x] Failure keeps typed value and displays backend error message
- [x] Unit tests in `add-origin-form.spec.tsx` pass (≥ 4)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add form component to register allowed origins`

---

### T14: Implement DeleteOriginDialog component

**What**: Confirmation dialog showing the target origin and warning that removing it blocks the widget on that domain, calling `deleteAllowedOriginAction` on confirm and closing without action on cancel.
**Where**: `frontend/src/features/widget/components/delete-origin-dialog.tsx`
**Depends on**: T13
**Reuses**: `frontend/src/features/documents/components/delete-document-dialog.tsx`, `Dialog`, `Button`
**Requirement**: WIDGET-02

**Done when**:

- [x] Dialog displays target origin and blocking warning
- [x] Cancel closes dialog without calling `deleteAllowedOriginAction`
- [x] Confirm calls `deleteAllowedOriginAction(origin.id)`, invokes `onDeleted(origin.id)` and closes on success, or shows error on failure
- [x] Unit tests in `delete-origin-dialog.spec.tsx` pass (≥ 4)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add confirmation dialog to remove allowed origin`

---

### T15: Implement AllowedOriginsSection component

**What**: Client container managing the local list of allowed origins, rendering `AddOriginForm`, empty state (`"Nenhum domínio cadastrado..."`), origin rows with remove trigger, `DeleteOriginDialog`, and `"Domínio removido com sucesso."` feedback.
**Where**: `frontend/src/features/widget/components/allowed-origins-section.tsx`
**Depends on**: T14
**Reuses**: `Card`, `Button`, `Badge`, `AddOriginForm`, `DeleteOriginDialog`
**Requirement**: WIDGET-02

**Done when**:

- [x] Empty list displays `"Nenhum domínio cadastrado. Adicione pelo menos um domínio para liberar o widget no seu site."`
- [x] Adding an origin prepends it to the top of the list
- [x] Clicking remove opens `DeleteOriginDialog`; confirming removes the row and shows `"Domínio removido com sucesso."`
- [x] Unit tests in `allowed-origins-section.spec.tsx` pass (≥ 4)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add allowed origins management section`

---

### T16: Implement WidgetPreviewCard component

**What**: Static visual mockup card with `"Pré-visualização"` badge, floating `"Ajuda"` launcher button styled with `--primary`, and toggleable sample chat window making zero network requests.
**Where**: `frontend/src/features/widget/components/widget-preview-card.tsx`
**Depends on**: T15
**Reuses**: `Card`, `Badge`, `Button`
**Requirement**: WIDGET-03

**Done when**:

- [x] Renders `"Pré-visualização"` badge, `"Ajuda"` button using `bg-primary` / `text-primary-foreground`, and sample messages
- [x] Clicking `"Ajuda"` or the close button toggles the mockup chat window open and closed without calling `fetch`
- [x] Unit tests in `widget-preview-card.spec.tsx` pass (≥ 3)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(widget): add static visual widget preview card`

---

### T17: Create /widget loading state

**What**: Static loading skeleton for `/widget` following the `/documents` loading convention.
**Where**: `frontend/src/app/(dashboard)/widget/loading.tsx`
**Depends on**: T16
**Reuses**: `frontend/src/app/(dashboard)/documents/loading.tsx`
**Requirement**: WIDGET-01

**Done when**:

- [x] Renders a clean Light Mode loading skeleton matching the `/widget` layout
- [x] Gate passes: frontend build + lint

**Tests**: none
**Gate**: build
**Commit**: `feat(widget): add loading state for widget page`

---

### T18: Create /widget dashboard page

**What**: Server Component `/widget` page calling `getWidgetConfig()`, rendering error card when fetch fails or composing `WidgetSnippetCard`, `AllowedOriginsSection`, and `WidgetPreviewCard`.
**Where**: `frontend/src/app/(dashboard)/widget/page.tsx`
**Depends on**: T17
**Reuses**: `frontend/src/app/(dashboard)/documents/page.tsx`, `getWidgetConfig`, `env.NEXT_PUBLIC_APP_URL`
**Requirement**: WIDGET-01, WIDGET-02, WIDGET-03

**Done when**:

- [x] Renders error message instead of empty snippet when `getWidgetConfig()` fails
- [x] Renders snippet card, allowed origins section, and static preview card on success
- [x] Unit tests in `page.spec.tsx` pass (≥ 2)
- [x] Gate passes: full Build gate (backend + frontend build, lint, unit, e2e)

**Tests**: unit
**Gate**: build
**Commit**: `feat(widget): add widget configuration dashboard page`

---

## Checks

**C1** - `GET /tenants/widget` returns 200 with `publicKey` and `allowedOrigins` newest first without `tenantId` (WIDGET-01, AC 1)
Proof: run backend-e2e | ✓ Tenants E2E > GET /tenants/widget returns publicKey and allowedOrigins newest first without tenantId

**C2** - `GET /tenants/widget` returns 401 without a valid JWT (WIDGET-01, AC 2)
Proof: run backend-e2e | ✓ Tenants E2E > GET /tenants/widget returns 401 without JWT

**C3** - `/tenants/*` routes take `tenantId` strictly from the JWT and ignore foreign `tenantId` fields (WIDGET-01, AC 3)
Proof: run backend-e2e | ✓ Tenants E2E > POST /tenants/allowed-origins ignores non-whitelisted tenantId or binds exclusively to JWT tenant

**C4** - `/widget` renders read-only `publicKey` and `<script src="<NEXT_PUBLIC_APP_URL>/widget.js" data-tenant-key="<publicKey>" async></script>` (WIDGET-01, AC 4)
Proof: run frontend-unit | ✓ WidgetSnippetCard > renders read-only publicKey and exact embed script snippet

**C5** - Clicking "Copiar código" copies the snippet and shows "Copiado!" for at least 2 seconds (WIDGET-01, AC 5)
Proof: run frontend-unit | ✓ WidgetSnippetCard > copies exact snippet to clipboard and shows Copiado! for 2 seconds

**C6** - Failed clipboard copy displays "Não foi possível copiar o código." and never "Copiado!" (WIDGET-01, AC 6)
Proof: run frontend-unit | ✓ WidgetSnippetCard > shows error message when clipboard copy fails

**C7** - Failed initial fetch on `/widget` displays an error message instead of an empty snippet (WIDGET-01, AC 7)
Proof: run frontend-unit | ✓ WidgetPage > displays error message when initial widget config fetch fails

**C8** - `POST /tenants/allowed-origins` normalizes valid `http(s)` origins and responds 201 with `{ id, origin, createdAt }` (WIDGET-02, AC 1)
Proof: run backend-e2e | ✓ Tenants E2E > POST /tenants/allowed-origins normalizes valid origins and returns 201

**C9** - `POST /tenants/allowed-origins` rejects invalid origins (empty, >255, non-http(s), wildcards, paths, query, hash, credentials) with 400 (WIDGET-02, AC 2)
Proof: run backend-e2e | ✓ Tenants E2E > POST /tenants/allowed-origins rejects invalid origin formats with 400

**C10** - `POST /tenants/allowed-origins` returns 409 on duplicate normalized origin for the same tenant (WIDGET-02, AC 3)
Proof: run backend-e2e | ✓ Tenants E2E > POST /tenants/allowed-origins returns 409 on duplicate origin for same tenant

**C11** - `POST /tenants/allowed-origins` returns 400 when tenant already has 20 allowed origins (WIDGET-02, AC 4)
Proof: run backend-e2e | ✓ Tenants E2E > POST /tenants/allowed-origins returns 400 when tenant reaches 20 origins limit

**C12** - Two different tenants can register the same origin in isolation (WIDGET-02, AC 5)
Proof: run backend-e2e | ✓ Tenants E2E > POST /tenants/allowed-origins allows two different tenants to register the same origin

**C13** - `DELETE /tenants/allowed-origins/:id` removes the tenant's origin and responds 200 `{ deleted: true }` (WIDGET-02, AC 6)
Proof: run backend-e2e | ✓ Tenants E2E > DELETE /tenants/allowed-origins/:id deletes owned origin and returns 200

**C14** - `DELETE /tenants/allowed-origins/:id` returns 400 for invalid UUID (WIDGET-02, AC 7)
Proof: run backend-e2e | ✓ Tenants E2E > DELETE /tenants/allowed-origins/:id returns 400 for invalid UUID

**C15** - `DELETE /tenants/allowed-origins/:id` returns 404 for unknown or another tenant's origin (WIDGET-02, AC 8)
Proof: run backend-e2e | ✓ Tenants E2E > DELETE /tenants/allowed-origins/:id returns 404 for missing or foreign tenant origin

**C16** - `POST /tenants/allowed-origins` and `DELETE /tenants/allowed-origins/:id` return 401 without JWT (WIDGET-02, AC 9)
Proof: run backend-e2e | ✓ Tenants E2E > POST and DELETE allowed-origins return 401 without JWT

**C17** - Submitting a valid origin on `/widget` adds it, clears input, shows "Domínio adicionado com sucesso." and prepends it to the list (WIDGET-02, AC 10)
Proof: run frontend-unit | ✓ AllowedOriginsSection > adds a valid origin, clears input, shows success message and prepends it

**C18** - Submitting an invalid origin format shows validation error under input and does not call the action (WIDGET-02, AC 11)
Proof: run frontend-unit | ✓ AddOriginForm > shows validation error and skips action for invalid origin

**C19** - While add-origin request is pending, submit button is disabled and shows "Adicionando..." (WIDGET-02, AC 12)
Proof: run frontend-unit | ✓ AddOriginForm > disables submit button and shows Adicionando... while submitting

**C20** - Failed add-origin request displays backend error message and preserves typed value (WIDGET-02, AC 13)
Proof: run frontend-unit | ✓ AddOriginForm > keeps typed value and shows backend error when action fails

**C21** - Empty allowed origins list displays the empty-state guidance message (WIDGET-02, AC 14)
Proof: run frontend-unit | ✓ AllowedOriginsSection > displays empty state message when no origins are registered

**C22** - Clicking remove opens confirmation dialog with origin and blocking warning (WIDGET-02, AC 15)
Proof: run frontend-unit | ✓ DeleteOriginDialog > displays origin and warning that removing blocks the widget

**C23** - Confirming removal deletes the origin, closes dialog, removes row and shows "Domínio removido com sucesso." (WIDGET-02, AC 16)
Proof: run frontend-unit | ✓ AllowedOriginsSection > removes origin after dialog confirmation and shows success message

**C24** - Canceling confirmation dialog closes dialog and keeps origin unchanged (WIDGET-02, AC 17)
Proof: run frontend-unit | ✓ DeleteOriginDialog > closes dialog without deleting when canceled

**C25** - Preview card renders "Pré-visualização" badge, "Ajuda" launcher with `--primary`, and toggles mockup chat window without network requests (WIDGET-03, AC 1, AC 2, AC 3)
Proof: run frontend-unit | ✓ WidgetPreviewCard > renders static preview with badge and toggles chat window with zero network calls

**C26** - Concurrent PG `23505` unique violation in `TenantsService.addAllowedOrigin` maps to 409 "Este domínio já está cadastrado." (WIDGET-02, Edge Case 3)
Proof: run backend-unit | ✓ TenantsService > maps PostgreSQL unique violation 23505 to ConflictException

---

## Handoff

The feature's live state, written as it happens - a compaction gives no warning.

**Settled mid-build:** none
**Dispatched:** Batch 1 (Phase 1: T1-T5) at fce2eab (returned); Batch 2 (Phase 2: T6-T11) at cc51ee4 (returned); Batch 3 (Phase 3: T12-T18) at 88e4ae5 (returned); Verifier at 686f557 (returned)
**Walked:** manual handoff (no browser tool available in CLI) — user to sign in at `/login`, open `/widget`, copy snippet ("Copiar código" -> "Copiado!"), add `https://meusite.com/` (normalized to `https://meusite.com`), retry duplicate (409), remove via confirmation dialog (returns to empty state), and toggle static preview launcher ("Ajuda") with zero network calls.

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3

Phase 1:  T1 → T2 → T3 → T4 → T5
Phase 2:  T6 → T7 → T8 → T9 → T10 → T11
Phase 3:  T12 → T13 → T14 → T15 → T16 → T17 → T18
```
