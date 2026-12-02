# Auth Flow Context

**Gathered:** 2026-12-02
**Spec:** `.specs/features/auth-flow/spec.md`
**Status:** Ready for design

---

## Feature Boundary

End-to-end multitenant authentication flow for `rag-widget-mvp`:
- Backend NestJS (`POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/me`, `DELETE /auth/me`) using stateless 24h JWT (`accessToken` only, no sessions table, no refresh token, no email verification).
- Frontend Next.js App Router (`/login`, `/register`, authenticated dashboard `/` with user dropdown containing "Meus dados" and "Sair", and `/account` page to edit profile/password and delete account), storing the JWT in an `httpOnly` cookie via Server Actions and validating forms with React Hook Form + Zod (`mode: "onTouched"`).

---

## Implementation Decisions

### Repository & Git Setup

- Target workspace: `/home/vittor/Documentos/Projetos/FullStack/rag-widget-mvp`.
- User approved initializing Git (`git init`) for atomic commits per task: *"Sim, usar rag-widget-mvp e inicializar git (git init) para commits atômicos do fluxo tlc-spec-driven"*.

### Post-Auth Redirect & Route Protection

- After successful login or registration (auto-login), redirect to `/` (initial authenticated dashboard showing tenant data from `GET /auth/me`).
- Authenticated users visiting `/login` or `/register` are redirected to `/`.
- User words: *"Redirecionar para / (painel autenticado inicial exibindo dados do tenant de GET /auth/me) e bloquear /login e /register para quem já está logado"*.

### Authenticated Navigation, Profile Editing & Account Deletion

- Authenticated dashboard header includes a user dropdown with two actions: **"Meus dados"** and **"Sair"**.
- **"Meus dados"** navigates to the account editing page (`/account`), backed by `PUT /auth/me`.
- Editable fields in `PUT /auth/me` and "Meus dados": **Nome da empresa** (`name`), **E-mail** (`email`), and optional **password change** requiring `currentPassword` + `newPassword` in the same flow.
- Inside "Meus dados", there is a **"Excluir conta"** button that opens a simple confirmation Dialog (*"Tem certeza? Essa ação é irreversível"*) before calling `DELETE /auth/me`, clearing the `httpOnly` cookie, and redirecting to `/login`.
- **"Sair"** clears the `httpOnly` cookie via Server Action and redirects to `/login`.
- User words: *"teremos um acesso a pagina de editar dados do usuario também, ou seja, teremos rota de PUT no auth/me também para poder editar os dados do usuario, dentro dessa pagina teremos um botão de deletar, no dropdown do usario teremos meus dados e sair"*, *"Nome da empresa e E-mail (com opção de alterar senha informando senha atual + nova senha no mesmo fluxo)"*, *"Dialog de confirmação simples (\"Tem certeza? Essa ação é irreversível\") com botão \"Excluir conta\""*.

### Registration Form & Password Rules

- Registration form (`/register`) fields: **Nome da empresa** (`name`), **E-mail** (`email`), **Senha** (`password`, minimum 8 characters), and **Confirmar senha** (`confirmPassword`).
- User words: *"Nome da empresa, E-mail, Senha (mín. 8 caracteres) e Confirmar senha"*.

### Agent's Discretion

- Concrete route path for "Meus dados" (`/account`, matching English route conventions `/login`, `/register`, `/documents`, `/widget`, `/conversations`).
- Rate-limit threshold on `/auth/login` and `/auth/register` (5 requests per 60 seconds per IP via `@Throttle`).
- Password hashing library (Node built-in `crypto.scrypt` or `bcryptjs`/`argon2` — decided in Design).

### Declined / Undiscussed Gray Areas → Assumptions

- None declined; technical defaults (route path `/account`, cookie name `access_token`, rate-limit numbers, disk cleanup on delete) are logged in `spec.md` Assumptions & Open Questions for confirmation.

---

## Specific References

- Backend conventions: `backend/AGENTS.md` (NestJS, Drizzle ORM, `ApiResponse<T>`, `class-validator` with `@MaxLength`, `@nestjs/throttler`, Vitest).
- Frontend conventions: `frontend/AGENTS.md` (Next.js App Router, Light Mode with `--primary`, shadcn/ui, React Hook Form + Zod `mode: "onTouched"`, `apiClient`, Server Actions in `*-action.ts`, `kebab-case`, Vitest + RTL).

---

## Deferred Ideas

- Email verification flow (explicitly deferred by user: *"sem verificação de email no momento"*).
- Refresh tokens and server-side session revocation table (explicitly excluded by user: *"nada de refresh, queremos um fluxo de autenticação simples"*).
- Password recovery / forgot-password flow.
