# widget-config proofs

**HEAD**: 3790fb2
**Tree**: clean
**Shell**: /bin/sh
**Result**: 28 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run backend-e2e / ✓ Tenants E2E > GET /tenants/widget returns publicKey and allowedOrigins newest first withou` | pass |
| C2 | `run backend-e2e / ✓ Tenants E2E > GET /tenants/widget returns 401 without JWT` | pass |
| C3 | `run backend-e2e / ✓ Tenants E2E > POST /tenants/allowed-origins ignores non-whitelisted tenantId or binds excl` | pass |
| C4 | `run frontend-unit / ✓ WidgetSnippetCard > renders read-only publicKey and exact embed script snippet` | pass |
| C5 | `run frontend-unit / ✓ WidgetSnippetCard > copies exact snippet to clipboard and shows Copiado! for 2 seconds` | pass |
| C6 | `run frontend-unit / ✓ WidgetSnippetCard > shows error message when clipboard copy fails` | pass |
| C7 | `run frontend-unit / ✓ WidgetPage > displays error message when initial widget config fetch fails` | pass |
| C8 | `run backend-e2e / ✓ Tenants E2E > POST /tenants/allowed-origins normalizes valid origins and returns 201` | pass |
| C9 | `run backend-e2e / ✓ Tenants E2E > POST /tenants/allowed-origins rejects invalid origin formats with 400` | pass |
| C10 | `run backend-e2e / ✓ Tenants E2E > POST /tenants/allowed-origins returns 409 on duplicate origin for same tenan` | pass |
| C11 | `run backend-e2e / ✓ Tenants E2E > POST /tenants/allowed-origins returns 400 when tenant reaches 20 origins lim` | pass |
| C12 | `run backend-e2e / ✓ Tenants E2E > POST /tenants/allowed-origins allows two different tenants to register the s` | pass |
| C13 | `run backend-e2e / ✓ Tenants E2E > DELETE /tenants/allowed-origins/:id deletes owned origin and returns 200` | pass |
| C14 | `run backend-e2e / ✓ Tenants E2E > DELETE /tenants/allowed-origins/:id returns 400 for invalid UUID` | pass |
| C15 | `run backend-e2e / ✓ Tenants E2E > DELETE /tenants/allowed-origins/:id returns 404 for missing or foreign tenan` | pass |
| C16 | `run backend-e2e / ✓ Tenants E2E > POST and DELETE allowed-origins return 401 without JWT` | pass |
| C17 | `run frontend-unit / ✓ AllowedOriginsSection > adds a valid origin, clears input, shows success message and pre` | pass |
| C18 | `run frontend-unit / ✓ AddOriginForm > shows validation error and skips action for invalid origin` | pass |
| C19 | `run frontend-unit / ✓ AddOriginForm > disables submit button and shows Adicionando... while submitting` | pass |
| C20 | `run frontend-unit / ✓ AddOriginForm > keeps typed value and shows backend error when action fails` | pass |
| C21 | `run frontend-unit / ✓ AllowedOriginsSection > displays empty state message when no origins are registered` | pass |
| C22 | `run frontend-unit / ✓ DeleteOriginDialog > displays origin and warning that removing blocks the widget` | pass |
| C23 | `run frontend-unit / ✓ AllowedOriginsSection > removes origin after dialog confirmation and shows success messa` | pass |
| C24 | `run frontend-unit / ✓ DeleteOriginDialog > closes dialog without deleting when canceled` | pass |
| C25 | `run frontend-unit / ✓ WidgetPreviewCard > renders static preview with badge and toggles chat window with zero ` | pass |
| C26 | `run backend-unit / ✓ TenantsService > maps PostgreSQL unique violation 23505 to ConflictException` | pass |
| Build | `cd backend && npm run build && npm run lint` | pass |
| Build | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run bui` | pass |

## Output

`Run backend-e2e` - exit 0

```
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > POST /tenants/allowed-origins ignores non-whitelisted tenantId or binds exclusively to JWT tenant 26ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > POST /tenants/allowed-origins normalizes valid origins and returns 201 12ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > POST /tenants/allowed-origins rejects invalid origin formats with 400 37ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > POST /tenants/allowed-origins returns 409 on duplicate origin for same tenant 12ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > POST /tenants/allowed-origins returns 400 when tenant reaches 20 origins limit 7ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > POST /tenants/allowed-origins allows two different tenants to register the same origin 10ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > DELETE /tenants/allowed-origins/:id deletes owned origin and returns 200 11ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > DELETE /tenants/allowed-origins/:id returns 400 for invalid UUID 7ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > DELETE /tenants/allowed-origins/:id returns 404 for missing or foreign tenant origin 9ms
 ✓ test/tenants.e2e-spec.ts > Tenants E2E > POST and DELETE allowed-origins return 401 without JWT 10ms

 Test Files  1 passed (1)
      Tests  12 passed (12)
   Start at  19:07:54
   Duration  1.13s (import 70%, tests 24%, transform 6%, worker 1%)
```

`Run frontend-unit` - exit 0

```
 ✓ src/features/widget/components/delete-origin-dialog.spec.tsx > DeleteOriginDialog > deletes origin, invokes onDeleted and closes on confirm 78ms
 ✓ src/features/widget/components/add-origin-form.spec.tsx > AddOriginForm > keeps typed value and shows backend error when action fails 25ms
 ✓ src/features/widget/components/add-origin-form.spec.tsx > AddOriginForm > clears input, calls onAdded and shows success message on valid submit 19ms
 ✓ src/features/widget/components/delete-origin-dialog.spec.tsx > DeleteOriginDialog > keeps dialog open and shows error message on failure 54ms
 ✓ src/features/widget/components/allowed-origins-section.spec.tsx > AllowedOriginsSection > removes origin after dialog confirmation and shows success message 106ms
 ✓ src/features/widget/components/allowed-origins-section.spec.tsx > AllowedOriginsSection > keeps origin unchanged when canceling removal dialog 51ms

 Test Files  11 passed (11)
      Tests  40 passed (40)
   Start at  19:07:56
   Duration  2.50s (environment 66%, setup 12%, tests 11%, import 9%, transform 2%, worker 1%)

(!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to become the default in a future major version of Vite:
  - ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1). Use a `.mjs` extension or set `"type": "module"` in the closest package.json
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.
```

`Run backend-unit` - exit 0

```
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > throws UnauthorizedException when tenant does not exist in getWidgetConfig 1ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > normalizes a valid origin, inserts it for the tenant, and returns AllowedOriginView 1ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > throws BadRequestException and persists nothing for invalid origin formats 2ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > throws BadRequestException when tenant already has 20 allowed origins 1ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > throws ConflictException when normalized origin is already registered for the same tenant 1ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > maps PostgreSQL unique violation 23505 to ConflictException 1ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > maps direct code 23505 unique violation error to ConflictException 0ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > rethrows unexpected database errors on insert 1ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > deletes an owned allowed origin and returns { deleted: true } 1ms
 ✓ src/modules/tenants/tenants.service.spec.ts > TenantsService > throws NotFoundException when deleting a missing or foreign-tenant origin 1ms

 Test Files  2 passed (2)
      Tests  20 passed (20)
   Start at  19:07:59
   Duration  652ms (import 89%, transform 6%, tests 3%, worker 2%)
```
