# Widget Config Context

**Gathered:** 2026-12-07
**Spec:** `.specs/features/widget-config/spec.md`
**Status:** Ready for spec approval

---

## Feature Boundary

Deliver the backend `tenants` module (widget configuration and `allowed_origins` CRUD) and the `/widget` dashboard page so a signed-in tenant can view and copy their embed `<script>` snippet, manage which website origins are allowed to load the widget, and see a static visual preview of the widget.

---

## Implementation Decisions

### `publicKey` Rotation

- `publicKey` is read-only in the MVP; no regeneration/rotation endpoint or UI action in this feature.
- User choice: "Somente leitura no MVP — exibir a publicKey e o snippet sem rotação agora".

### `allowed_origins` Validation & Limits

- Accept exact origins in `http(s)://host[:port]` format only.
- Normalize automatically (strip trailing slash, lowercase scheme and host, drop default ports via standard URL origin parsing).
- Reject wildcards (`*`), paths (other than empty or `/`), query strings, hashes, credentials, and non-`http(s)` protocols.
- Enforce a maximum of 20 allowed origins per tenant.
- User choice: "Origem exata http(s)://host[:porta], normalizando trailing slash/lowercase, sem wildcards, limite de 20 por tenant".

### Widget Preview on `/widget`

- Include a static visual preview (mockup of the floating button and chat window) on `/widget` now, without calling any chat or `/embed/[publicKey]` backend endpoints.
- User choice: "Incluir um preview visual estático (mockup da janela do chat) na tela /widget agora".

### Origin Deletion Confirmation

- Removing an allowed origin requires a confirmation dialog warning that the widget will stop working on that domain.
- User choice: "Diálogo de confirmação antes de remover (remover uma origem bloqueia o widget naquele domínio)".

### Agent's Discretion

- Visual styling and layout of `/widget` following the existing Light Mode + `--primary` (`#22c55e`) design system and shadcn/ui primitives from `frontend/AGENTS.md`.
- Exact API route paths under `/tenants` (e.g., `GET /tenants/widget`, `POST /tenants/allowed-origins`, `DELETE /tenants/allowed-origins/:id`).

### Declined / Undiscussed Gray Areas → Assumptions

- None — all product gray areas were answered directly by the user. Remaining technical defaults (ordering, error messages, rate limiting, clipboard fallback) are logged in `spec.md` under `## Assumptions & Open Questions`.

---

## Specific References

- No external design captures provided; follows existing dashboard conventions in `frontend/AGENTS.md` and `backend/AGENTS.md`.

---

## Deferred Ideas

- `publicKey` rotation/regeneration with invalidation warning (future enhancement if needed post-MVP).
- Live interactive widget preview backed by `/embed/[publicKey]` and RAG chat (next feature).
