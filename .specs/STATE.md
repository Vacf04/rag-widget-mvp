# Project State

## Decisions

| ID | Date | Decision | Rationale | Status |
| --- | --- | --- | --- | --- |
| AD-001 | 2026-12-02 | Stateless 24h JWT (`{ sub: tenantId, email }`) returned in JSON `ApiResponse<{ accessToken }>` by NestJS and stored in Next.js `httpOnly` cookie `access_token` | User requested simple JWT auth without sessions table or refresh tokens, with backend returning only the token and Next.js managing the `httpOnly` cookie. | active |
| AD-002 | 2026-12-02 | `JwtAuthGuard` verifies Bearer JWT with `JwtService` and confirms `tenantId` (`sub`) still exists in `tenants` table before attaching `request.tenant` | Guarantees deleted tenants cannot replay previously issued 24h JWTs on any protected route across all future modules (`documents`, `tenants`, `conversations`, `notifications`). | active |
| AD-003 | 2026-12-02 | Password hashing uses Node built-in `crypto.scrypt` with per-password 16-byte random salt (`<saltHex>:<hashHex>`) verified with `crypto.timingSafeEqual` | Zero native binary build dependencies while providing strong memory-hard KDF security and constant-time comparison. | active |
| AD-004 | 2026-12-04 | BullMQ processors run inside the API process (`@Processor` in the owning module); queue name, job name and retry policy live in `src/infra/queues/queues.constants.ts` | User chose "Mesmo processo da API" for the ingestion worker: one command, easier to learn. A separate worker entrypoint is a later change. | active |
| AD-005 | 2026-12-04 | Dashboard file uploads go Browser → Server Action (`FormData`) → `apiClient` → NestJS, with `experimental.serverActions.bodySizeLimit` sized to the upload limit | The JWT lives in an `httpOnly` cookie (AD-001), so the browser cannot call NestJS directly. | active |

## Handoff

- Completed feature: `auth-flow` (21 tasks T1-T21, 3 verifier findings closed in `cc87f88`).
- Completed feature: `document-upload` (29 tasks T1-T29, 1 verifier finding closed in `66e7454`).
- Completed feature: `widget-config` (18 tasks T1-T18, 2 verifier findings closed in `a9926e3`).
- Completed feature: `widget-chat` (24 tasks T1-T24, 2 verifier findings closed in `ecdca87`).
