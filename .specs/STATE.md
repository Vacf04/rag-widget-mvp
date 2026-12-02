# Project State

## Decisions

| ID | Date | Decision | Rationale | Status |
| --- | --- | --- | --- | --- |
| AD-001 | 2026-12-02 | Stateless 24h JWT (`{ sub: tenantId, email }`) returned in JSON `ApiResponse<{ accessToken }>` by NestJS and stored in Next.js `httpOnly` cookie `access_token` | User requested simple JWT auth without sessions table or refresh tokens, with backend returning only the token and Next.js managing the `httpOnly` cookie. | active |
| AD-002 | 2026-12-02 | `JwtAuthGuard` verifies Bearer JWT with `JwtService` and confirms `tenantId` (`sub`) still exists in `tenants` table before attaching `request.tenant` | Guarantees deleted tenants cannot replay previously issued 24h JWTs on any protected route across all future modules (`documents`, `tenants`, `conversations`, `notifications`). | active |
| AD-003 | 2026-12-02 | Password hashing uses Node built-in `crypto.scrypt` with per-password 16-byte random salt (`<saltHex>:<hashHex>`) verified with `crypto.timingSafeEqual` | Zero native binary build dependencies while providing strong memory-hard KDF security and constant-time comparison. | active |

## Handoff

- Active feature: `auth-flow`
- Phase: Design & Tasks drafted, awaiting user approval of `tasks.md`.
