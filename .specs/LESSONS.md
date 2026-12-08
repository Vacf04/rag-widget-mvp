# LESSONS - auto-maintained by scripts/lessons.py

> Machine-owned. Do NOT hand-edit. Changes are overwritten on the next `lessons.py` write.
> Canonical state lives in `.specs/lessons.json`. Edit lessons only via the script.
> promote_threshold=2 distinct features · window_days=45 · quarantine_threshold=2

## Confirmed (load these at Plan/Checks)

Corroborated across multiple features. Safe to apply as guidance.

_none_

## Candidates (under observation - do NOT load as guidance yet)

Seen once or not yet corroborated. Tracked, not trusted.

### L-001 - Hash password before checking duplicate email on register and return generic HTTP 400 to prevent enumeration and timing leaks
- signal: `spec_deviation` · recurrence: 1 feature(s) · scope: `backend/auth` · harmful: 0
- features: auth-flow
- evidence: AUTH-01 AC 2 / C2 / C21 (backend/auth)
- last seen: 2026-12-02T20:22:44Z

### L-002 - Verify JWT signature, sub claim, and exact TTL (exp - iat) in auth E2E tests instead of asserting only typeof token === string
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `backend/auth` · harmful: 0
- features: auth-flow
- evidence: backend/test/auth.e2e-spec.ts / C6 (backend/auth)
- last seen: 2026-12-02T20:22:44Z

### L-003 - For filesystem edge cases like missing-file deletion, prove HTTP status and ENOENT handling in e2e with the real storage provider rather than mocking storage.remove in a unit test.
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `backend/e2e` · harmful: 0
- features: document-upload
- evidence: C37 (backend/e2e)
- last seen: 2026-12-04T21:43:13Z

### L-004 - When a check bundles multiple ACs into one named proof test, assert every bundled requirement inside that exact test rather than splitting assertions across sibling tests.
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `frontend/tests` · harmful: 0
- features: widget-config
- evidence: C25 (frontend/tests)
- last seen: 2026-12-07T22:08:27Z

### L-005 - Validate raw URL strings for control characters, backslashes, and non-root path segments before calling new URL(), because WHATWG URL silently collapses dot-segments and strips tabs/newlines.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `validation/url` · harmful: 0
- features: widget-config
- evidence: WIDGET-02 AC 2 (validation/url)
- last seen: 2026-12-07T22:08:27Z

### L-006 - In Drizzle query-builder fakes, inspect the orderBy SQL expression and respect asc/desc direction instead of hardcoding sort order.
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `backend/tests` · harmful: 0
- features: widget-chat
- evidence: C1 (vector-search.service.spec.ts) (backend/tests)
- last seen: 2026-12-08T20:35:03Z

### L-007 - In Drizzle select mocks, enforce .limit(n) via result.slice(0, n) and seed >n rows so changing or removing a limit fails the test.
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `backend/tests` · harmful: 0
- features: widget-chat
- evidence: C6 (chat.service.spec.ts) (backend/tests)
- last seen: 2026-12-08T20:35:03Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
