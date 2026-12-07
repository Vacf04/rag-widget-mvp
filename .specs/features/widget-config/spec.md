# Widget Config Specification

**Approved**: 2026-12-07 - user: "aprovo, siga"

## Problem Statement

A signed-in tenant currently has no way to obtain the embeddable `<script>` tag for their website or to configure which origins are allowed to host the widget. Although the `tenants.public_key` column and `allowed_origins` table already exist in PostgreSQL, there is no `tenants` backend module and no `/widget` dashboard page. This feature delivers widget configuration and `allowed_origins` management so the upcoming public chat and `/embed/[publicKey]` routes can enforce origin allowlisting and `CSP frame-ancestors` from day one.

## Goals

- [ ] A signed-in tenant opens `/widget` and copies a ready-to-paste `<script>` snippet bound to their `publicKey` and `NEXT_PUBLIC_APP_URL`.
- [ ] A signed-in tenant lists, adds (validated, normalized, up to 20) and removes (with confirmation) their tenant's `allowed_origins` with strict multitenant isolation.
- [ ] A signed-in tenant inspects a static visual mockup of the floating widget button and chat window on `/widget` without requiring the `/embed/[publicKey]` backend.

## Out of Scope

| Feature | Reason |
| --- | --- |
| `publicKey` regeneration / rotation | User chose read-only `publicKey` for the MVP. |
| Live interactive chat or `/embed/[publicKey]` route | Belongs to the next feature (`rag-chat-widget`). |
| Wildcard subdomains (e.g. `https://*.example.com`) | User chose exact `http(s)://host[:port]` origins only. |
| Widget appearance customization (colors, title, greeting) | Not part of the MVP schema or scope in `AGENTS.md`. |
| Pagination of `allowed_origins` | Hard cap of 20 origins per tenant; returning the full list is fast and simple. |
| Origin verification / DNS check | Out of scope for MVP. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| `publicKey` rotation | Read-only in MVP (display `publicKey` and embed snippet only) | User answer: "Somente leitura no MVP — exibir a publicKey e o snippet sem rotação agora". | y |
| Allowed origin format & limit | Exact `http(s)://host[:port]`, normalized (strip trailing `/`, lowercase scheme/host, drop default ports), no wildcards/paths/queries/hashes/credentials, max 20 per tenant | User answer: "Origem exata http(s)://host[:porta], normalizando trailing slash/lowercase, sem wildcards, limite de 20 por tenant". | y |
| Preview on `/widget` | Static visual mockup of the floating button and chat window (no live backend calls) | User answer: "Incluir um preview visual estático (mockup da janela do chat) na tela /widget agora". | y |
| Origin deletion UX | Confirmation dialog before deleting | User answer: "Diálogo de confirmação antes de remover (remover uma origem bloqueia o widget naquele domínio)". | y |
| Origin list ordering | Newest first (`createdAt DESC`) | Matches `/documents` list ordering so a newly added origin appears immediately at the top. | y (spec approved) |
| Snippet format | `<script src="${NEXT_PUBLIC_APP_URL}/widget.js" data-tenant-key="${publicKey}" async></script>` (trailing slash stripped from `NEXT_PUBLIC_APP_URL`) | Matches `public/widget.js` (`data-tenant-key` attribute) and `frontend/src/lib/env.ts` (`NEXT_PUBLIC_APP_URL`). | y (spec approved) |
| Duplicate origin across tenants | Allowed — uniqueness is scoped to `(tenantId, origin)` | Matches existing DB unique index `allowed_origins_tenant_origin_idx` and multitenant isolation. | y (spec approved) |
| Rate limiting | Global default throttle (60 requests / 60 s) applies; no extra override | Authenticated configuration endpoints with low request volume. | y (spec approved) |
| Input string max length | `@MaxLength(255)` on `origin` DTO field | Required by `backend/AGENTS.md` rule 4 for all string DTO fields. | y (spec approved) |
| Observability, external dependencies, state transitions | N/A for this scope | Pure CRUD against local PostgreSQL with no background workers, no third-party calls, and no entity state machine. | y (spec approved) |

**Open questions:** none - all resolved or logged above (required before the spec is confirmed).

---

## User Stories

### P1: View and copy widget embed snippet ⭐ MVP

**User Story**: As a signed-in tenant, I want to view my `publicKey` and copy the ready-to-use `<script>` snippet on `/widget` so that I can install the chat widget on my site.

**Why P1**: Copying the embed snippet is the primary reason a tenant opens `/widget`.

**Acceptance Criteria**:

1. WHEN a signed-in tenant sends `GET /tenants/widget` THEN the backend SHALL respond `200` with `{ publicKey, allowedOrigins }` for the authenticated tenant, where `allowedOrigins` is ordered by `createdAt` descending and each item contains `id`, `origin`, and `createdAt` (and SHALL NOT contain `tenantId`).
2. IF `GET /tenants/widget` is called without a valid JWT THEN the backend SHALL respond `401`.
3. The backend SHALL extract `tenantId` exclusively from the authenticated JWT on every `/tenants/*` route, never from request body, query or path parameters.
4. WHEN a signed-in tenant opens `/widget` THEN the dashboard SHALL display the tenant's `publicKey` (read-only) and the embed snippet `<script src="<NEXT_PUBLIC_APP_URL>/widget.js" data-tenant-key="<publicKey>" async></script>`.
5. WHEN the tenant clicks "Copiar código" on `/widget` THEN the dashboard SHALL copy the exact embed snippet to the clipboard and change the button label to "Copiado!" for at least 2 seconds.
6. IF copying to the clipboard fails THEN the dashboard SHALL display "Não foi possível copiar o código." and SHALL NOT show "Copiado!".
7. IF the initial fetch of widget configuration fails on `/widget` THEN the dashboard SHALL display an error message instead of an empty snippet.

**Independent Test**: Sign in, navigate to `/widget`, verify the snippet contains `NEXT_PUBLIC_APP_URL/widget.js` and the tenant's `publicKey`, and click "Copiar código" to confirm clipboard copy and "Copiado!" feedback.

---

### P1: Manage `allowed_origins` (add, list, remove) ⭐ MVP

**User Story**: As a signed-in tenant, I want to add and remove allowed website origins so that only my authorized domains can embed and call my widget.

**Why P1**: Origin allowlisting is mandatory for widget security (`Origin` check on public API routes and `CSP frame-ancestors` on `/embed/[publicKey]`).

**Acceptance Criteria**:

1. WHEN a signed-in tenant sends `POST /tenants/allowed-origins` with a valid `http://` or `https://` origin (e.g. `HTTPS://Exemplo.com/` or `http://localhost:3000`) THEN the backend SHALL normalize it to its exact origin (`https://exemplo.com` or `http://localhost:3000`), persist it for the authenticated tenant, and respond `201` with `{ id, origin, createdAt }`.
2. IF `POST /tenants/allowed-origins` receives an empty string, a string longer than 255 characters, a non-`http(s)` URL, a URL containing wildcards (`*`), paths other than `/`, query strings (`?`), fragments (`#`), or user credentials (`user:pass@`) THEN the backend SHALL respond `400` with message "Informe uma origem válida (ex: https://seusite.com)." and persist nothing.
3. IF `POST /tenants/allowed-origins` receives an origin whose normalized value is already registered for the same tenant THEN the backend SHALL respond `409` with message "Este domínio já está cadastrado." and persist nothing.
4. IF the authenticated tenant already has 20 rows in `allowed_origins` THEN `POST /tenants/allowed-origins` SHALL respond `400` with message "Limite máximo de 20 domínios atingido." and persist nothing.
5. WHEN two different tenants submit the same origin via `POST /tenants/allowed-origins` THEN the backend SHALL allow both and store one isolated record per tenant.
6. WHEN a signed-in tenant sends `DELETE /tenants/allowed-origins/:id` for an origin belonging to that tenant THEN the backend SHALL remove the record and respond `200` with `{ deleted: true }`.
7. IF `DELETE /tenants/allowed-origins/:id` receives an invalid UUID THEN the backend SHALL respond `400`.
8. IF `DELETE /tenants/allowed-origins/:id` targets an ID that does not exist or belongs to another tenant THEN the backend SHALL respond `404` with message "Origem não encontrada." and delete nothing.
9. IF `POST /tenants/allowed-origins` or `DELETE /tenants/allowed-origins/:id` is called without a valid JWT THEN the backend SHALL respond `401`.
10. WHEN a tenant on `/widget` submits a valid origin in the add-origin form THEN the dashboard SHALL add it, clear the input, show "Domínio adicionado com sucesso." and display the normalized origin at the top of the list.
11. IF the tenant submits an invalid origin format in the add-origin form on `/widget` THEN the dashboard SHALL show "Informe uma origem válida (ex: https://seusite.com)." under the input and SHALL NOT send the request.
12. WHILE the add-origin request is in progress the dashboard SHALL disable the submit button and show "Adicionando...".
13. IF the add-origin request fails (e.g. duplicate or limit reached) THEN the dashboard SHALL show the backend's error message and keep the typed value in the input.
14. WHILE the tenant has no allowed origins the dashboard SHALL display "Nenhum domínio cadastrado. Adicione pelo menos um domínio para liberar o widget no seu site."
15. WHEN the tenant clicks the remove action on an allowed origin THEN the dashboard SHALL open a confirmation dialog showing the origin and warning that removing it will block the widget on that domain.
16. WHEN the tenant confirms removal in the dialog THEN the dashboard SHALL delete the origin, close the dialog, remove the row from the list and show "Domínio removido com sucesso."
17. WHEN the tenant cancels the confirmation dialog THEN the dashboard SHALL close the dialog and keep the origin unchanged.

**Independent Test**: On `/widget`, add `https://meusite.com/`, see `https://meusite.com` appear in the list, attempt to add it again to verify `409` duplicate error, then remove it via the confirmation dialog and see the empty state return.

---

### P2: Static visual widget preview on `/widget`

**User Story**: As a signed-in tenant, I want to see a static visual preview of the widget on `/widget` so that I know how the floating button and chat window will look on my site before installing the script.

**Why P2**: Helps the tenant understand what they are embedding while the live `/embed/[publicKey]` chat is built in the next feature.

**Acceptance Criteria**:

1. WHEN a signed-in tenant opens `/widget` THEN the dashboard SHALL render a preview card containing a mockup floating launcher button ("Ajuda") and a mockup chat window showing sample messages, styled with the app's `--primary` color token.
2. WHEN the tenant clicks the mockup launcher button or close control inside the preview card THEN the dashboard SHALL toggle the mockup chat window between open and closed states without making any network requests.
3. The static preview SHALL clearly indicate it is a visual preview (e.g. badge "Pré-visualização") and SHALL NOT send messages to any backend endpoint.

**Independent Test**: On `/widget`, click the preview launcher button to toggle the mockup chat window open and closed; verify zero network requests are triggered.

---

## Edge Cases

- IF a tenant enters an origin with leading/trailing spaces and uppercase host (e.g. `  HTTPS://App.Example.COM:443/  `) THEN the backend SHALL trim and normalize it to `https://app.example.com` before checking duplicates and saving.
- IF a tenant enters a URL with a path such as `https://example.com/contato` THEN both the frontend form validation and the backend SHALL reject it with "Informe uma origem válida (ex: https://seusite.com)."
- IF two concurrent `POST /tenants/allowed-origins` requests submit the same origin for the same tenant THEN the database unique index `allowed_origins_tenant_origin_idx` SHALL prevent duplicates and the backend SHALL translate the unique-violation error into `409` ("Este domínio já está cadastrado.").
- WHEN a tenant views `/widget` on a narrow viewport (375 px) THEN the `<script>` code block SHALL scroll horizontally without causing page-level horizontal overflow.
- IF an unauthenticated visitor navigates directly to `/widget` THEN the existing `(dashboard)/layout.tsx` guard SHALL redirect them to `/login`.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| WIDGET-01 | P1: View and copy widget embed snippet | Execute | Implementing |
| WIDGET-02 | P1: Manage `allowed_origins` (add, list, remove) | Execute | Implementing |
| WIDGET-03 | P2: Static visual widget preview on `/widget` | Execute | Implementing |

**Coverage:** 3 total, 3 mapped to tasks, 0 unmapped

---

## Sources

- [AGENTS.md](../../../AGENTS.md) - MVP macro architecture and multitenant isolation rules
- [backend/AGENTS.md](../../../backend/AGENTS.md) - NestJS module structure, `ApiResponse<T>`, DTO `@MaxLength`, `tenants` module conventions
- [frontend/AGENTS.md](../../../frontend/AGENTS.md) - Next.js App Router, shadcn/ui, Tailwind v4 `--primary`, Server Actions, `/widget` route conventions
- [context.md](context.md) - User decisions on `publicKey` read-only, origin validation/limit, static preview, and delete confirmation

---

## Success Criteria

- [ ] Signed-in tenant can copy a valid embed `<script>` tag from `/widget` in one click.
- [ ] Signed-in tenant can add up to 20 normalized `allowed_origins`, gets clear `400`/`409` feedback on invalid/duplicate/limit cases, and can remove an origin after confirmation.
- [ ] Cross-tenant access or deletion of `allowed_origins` is impossible (`404` on foreign ID, `401` without JWT).
- [ ] Static widget preview toggles open/closed on `/widget` with zero network calls.
