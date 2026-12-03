# auth-flow proofs

**HEAD**: 5aee5fe
**Tree**: clean
**Shell**: /bin/sh
**Result**: 23 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run backend-e2e / ✓ AuthController (e2e) > POST /auth/register > creates tenant and returns 24h accessToken wi` | pass |
| C2 | `run backend-e2e / ✓ AuthController (e2e) > POST /auth/register > rejects duplicate email with generic 400 and ` | pass |
| C3 | `run backend-e2e / ✓ AuthController (e2e) > POST /auth/register > rejects invalid payload and unknown propertie` | pass |
| C4 | `run frontend-unit / ✓ registerAction > stores httpOnly access_token cookie and redirects to / on success` | pass |
| C5 | `run frontend-unit / ✓ RegisterForm > validates fields onTouched on blur without submitting` | pass |
| C6 | `run backend-e2e / ✓ AuthController (e2e) > POST /auth/login > authenticates valid credentials and returns acce` | pass |
| C7 | `run backend-e2e / ✓ AuthController (e2e) > POST /auth/login > returns 401 Credenciais inválidas for invalid cr` | pass |
| C8 | `run frontend-unit / ✓ loginAction > stores httpOnly access_token cookie and redirects to / on success` | pass |
| C9 | `run frontend-unit / ✓ LoginForm > validates fields onTouched on blur without submitting` | pass |
| C10 | `run frontend-unit / ✓ Route protection layouts > redirects unauthenticated visitor on dashboard to /login` | pass |
| C11 | `run backend-e2e / ✓ AuthController (e2e) > GET /auth/me > returns tenant profile without passwordHash` | pass |
| C12 | `run backend-e2e / ✓ AuthController (e2e) > GET /auth/me > returns 401 when token is missing or invalid` | pass |
| C13 | `run frontend-unit / ✓ UserMenu > renders Meus dados link and invokes logoutAction on Sair` | pass |
| C14 | `run backend-e2e / ✓ AuthController (e2e) > PUT /auth/me > updates name and email without changing password` | pass |
| C15 | `run backend-e2e / ✓ AuthController (e2e) > PUT /auth/me > updates password when currentPassword matches` | pass |
| C16 | `run backend-e2e / ✓ AuthController (e2e) > PUT /auth/me > rejects password change with missing or wrong curren` | pass |
| C17 | `run frontend-unit / ✓ AccountForm > pre-fills tenant data and submits updates with success feedback` | pass |
| C18 | `run backend-e2e / ✓ AuthController (e2e) > DELETE /auth/me > deletes tenant and rejects subsequent replay of t` | pass |
| C19 | `run frontend-unit / ✓ DeleteAccountDialog > opens confirmation dialog and calls deleteAccountAction on confirm` | pass |
| C20 | `run backend-e2e / ✓ AuthController (e2e) > Rate limiting > returns 429 after 5 login requests within 60 second` | pass |
| C21 | `run backend-unit / ✓ AuthService > maps PostgreSQL unique constraint 23505 to BadRequestException on register` | pass |
| Build | `cd backend && npm run build && npm run lint` | pass |
| Build | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run bui` | pass |

## Output

`Run backend-e2e` - exit 0

```
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > POST /auth/register > rejects invalid payload and unknown properties with 400 13ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > POST /auth/login > authenticates valid credentials and returns accessToken without cookies 94ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > POST /auth/login > returns 401 Credenciais inválidas for invalid credentials 91ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > GET /auth/me > returns tenant profile without passwordHash 67ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > GET /auth/me > returns 401 when token is missing or invalid 26ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > PUT /auth/me > updates name and email without changing password 50ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > PUT /auth/me > updates password when currentPassword matches 151ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > PUT /auth/me > rejects password change with missing or wrong currentPassword and duplicate email 125ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > DELETE /auth/me > deletes tenant and rejects subsequent replay of the same JWT with 401 45ms
 ✓ test/auth.e2e-spec.ts > AuthController (e2e) > Rate limiting > returns 429 after 5 login requests within 60 seconds 16ms

 Test Files  1 passed (1)
      Tests  12 passed (12)
   Start at  17:22:00
   Duration  1.94s (tests 51%, import 46%, transform 2%)
```

`Run frontend-unit` - exit 0

```
 ✓ src/features/auth/actions/delete-account-action.spec.ts > deleteAccountAction > returns session expired error without calling API when token is missing 1ms
 ✓ src/features/auth/actions/logout-action.spec.ts > logoutAction > clears access_token cookie and redirects to /login 4ms

 Test Files  13 passed (13)
      Tests  52 passed (52)
   Start at  17:22:03
   Duration  3.54s (environment 64%, setup 12%, tests 11%, import 10%, transform 2%, worker 1%)

Environment  jsdom was created 13 times · 17.97s total, 64% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

(!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to become the default in a future major version of Vite:
  - ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1). Use a `.mjs` extension or set `"type": "module"` in the closest package.json
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.
```

`Run backend-unit` - exit 0

```
 ✓ src/modules/auth/guards/jwt-auth.guard.spec.ts > JwtAuthGuard > attaches tenant to request and returns true for a valid Bearer JWT of an existing tenant 3ms
 ✓ src/modules/auth/guards/jwt-auth.guard.spec.ts > JwtAuthGuard > throws UnauthorizedException when Authorization header is missing 1ms
 ✓ src/modules/auth/guards/jwt-auth.guard.spec.ts > JwtAuthGuard > throws UnauthorizedException when Authorization header is not Bearer 0ms
 ✓ src/modules/auth/guards/jwt-auth.guard.spec.ts > JwtAuthGuard > throws UnauthorizedException when JWT verification fails or token is expired 1ms
 ✓ src/modules/auth/guards/jwt-auth.guard.spec.ts > JwtAuthGuard > throws UnauthorizedException when tenant no longer exists in database 1ms
 ✓ src/modules/auth/auth.controller.spec.ts > AuthController > wraps register response in ApiResponse with status 201 3ms
 ✓ src/modules/auth/auth.controller.spec.ts > AuthController > wraps login response in ApiResponse with status 200 1ms
 ✓ src/modules/auth/auth.controller.spec.ts > AuthController > wraps getMe response in ApiResponse with status 200 1ms
 ✓ src/modules/auth/auth.controller.spec.ts > AuthController > wraps updateMe response in ApiResponse with status 200 1ms
 ✓ src/modules/auth/auth.controller.spec.ts > AuthController > wraps deleteMe response in ApiResponse with status 200 1ms

 Test Files  5 passed (5)
      Tests  33 passed (33)
   Start at  17:22:07
   Duration  1.17s (import 86%, tests 10%, transform 3%, worker 1%)
```
