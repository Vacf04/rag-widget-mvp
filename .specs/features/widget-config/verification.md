# widget-config verification

**Verdict**: FAIL
**Proofs**: `proofs.md` at 686f557
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `tenants.e2e-spec.ts` `GET /tenants/widget returns publicKey and allowedOrigins newest first without tenantId` | yes |
| C2 | `tenants.e2e-spec.ts` `GET /tenants/widget returns 401 without JWT` | yes |
| C3 | `tenants.e2e-spec.ts` `POST /tenants/allowed-origins ignores non-whitelisted tenantId or binds exclusively to JWT tenant` | yes |
| C4 | `widget-snippet-card.spec.tsx` `renders read-only publicKey and exact embed script snippet` | yes |
| C5 | `widget-snippet-card.spec.tsx` `copies exact snippet to clipboard and shows Copiado! for 2 seconds` | yes |
| C6 | `widget-snippet-card.spec.tsx` `shows error message when clipboard copy fails` | yes |
| C7 | `page.spec.tsx` `displays error message when initial widget config fetch fails` | yes |
| C8 | `tenants.e2e-spec.ts` `POST /tenants/allowed-origins normalizes valid origins and returns 201` | yes |
| C9 | `tenants.e2e-spec.ts` `POST /tenants/allowed-origins rejects invalid origin formats with 400` | yes |
| C10 | `tenants.e2e-spec.ts` `POST /tenants/allowed-origins returns 409 on duplicate origin for same tenant` | yes |
| C11 | `tenants.e2e-spec.ts` `POST /tenants/allowed-origins returns 400 when tenant reaches 20 origins limit` | yes |
| C12 | `tenants.e2e-spec.ts` `POST /tenants/allowed-origins allows two different tenants to register the same origin` | yes |
| C13 | `tenants.e2e-spec.ts` `DELETE /tenants/allowed-origins/:id deletes owned origin and returns 200` | yes |
| C14 | `tenants.e2e-spec.ts` `DELETE /tenants/allowed-origins/:id returns 400 for invalid UUID` | yes |
| C15 | `tenants.e2e-spec.ts` `DELETE /tenants/allowed-origins/:id returns 404 for missing or foreign tenant origin` | yes |
| C16 | `tenants.e2e-spec.ts` `POST and DELETE allowed-origins return 401 without JWT` | yes |
| C17 | `allowed-origins-section.spec.tsx` `adds a valid origin, clears input, shows success message and prepends it` | yes |
| C18 | `add-origin-form.spec.tsx` `shows validation error and skips action for invalid origin` | yes |
| C19 | `add-origin-form.spec.tsx` `disables submit button and shows Adicionando... while submitting` | yes |
| C20 | `add-origin-form.spec.tsx` `keeps typed value and shows backend error when action fails` | yes |
| C21 | `allowed-origins-section.spec.tsx` `displays empty state message when no origins are registered` | yes |
| C22 | `delete-origin-dialog.spec.tsx` `displays origin and warning that removing blocks the widget` | yes |
| C23 | `allowed-origins-section.spec.tsx` `removes origin after dialog confirmation and shows success message` | yes |
| C24 | `delete-origin-dialog.spec.tsx` `closes dialog without deleting when canceled` | yes |
| C25 | `widget-preview-card.spec.tsx` `renders static preview with badge and toggles chat window with zero network calls` | yes (fixed in `a9926e3`: asserts `bg-primary`/`text-primary-foreground` on launcher and header close control toggle) |
| C26 | `tenants.service.spec.ts` `maps PostgreSQL unique violation 23505 to ConflictException` | yes |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| C25 proof test passes even if `--primary` styling on the "Ajuda" launcher or the preview header close button is broken | `frontend/src/features/widget/components/widget-preview-card.spec.tsx:16-37` asserts badge, sample message, and launcher toggle only; `bg-primary` check and `Fechar pré-visualização` button toggle are in separate sibling tests not referenced by C25 | Assert `bg-primary` / `text-primary-foreground` on the "Ajuda" launcher and closing via the `Fechar pré-visualização` control inside the test selected by C25 | `a9926e3` (C25) |
| Origin validator accepts URLs with dot-segment paths, backslashes, and embedded control characters instead of rejecting them (WIDGET-02 AC 2) | Own-example probe against `backend/src/modules/tenants/utils/origin-validator.ts` and `frontend/src/features/widget/utils/widget-snippet.ts`: `https://example.com/contato/..`, `https://example.com/.`, `https://example.com\`, and `https://ex\nample.com` all normalize to `https://example.com` instead of `null` because WHATWG `new URL()` collapses dot-segments, converts `\`, and strips `\t`/`\n`/`\r` before `parsed.pathname` is checked | Reject raw inputs containing control/whitespace characters inside the URL (`/\s/` or `[\r\n\t]`), backslashes (`\`), or any path suffix other than optional single trailing `/` (e.g. compare raw path after `scheme://authority` before `new URL()` collapses dot-segments) in both backend `normalizeAllowedOrigin` and frontend `normalizeOriginInput`, and add unit/e2e assertions for these cases | `a9926e3` (C9) |
