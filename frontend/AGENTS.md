# AGENTS.md — Frontend (Next.js)

## Stack & Padrões

- **Framework:** Next.js (App Router), React 19 (Server Components por padrão).
- **Estilização:** Tailwind CSS v4. Usar sempre `cn()` de `@/lib/utils` (`clsx` + `tailwind-merge`).
- **Componentes:** shadcn/ui em `src/components/ui/` baseado em **@radix-ui** + **class-variance-authority (`cva`)**.
- **Ícones:** `lucide-react`.
- **Formulários & Validação:** React Hook Form + Zod (`@hookform/resolvers/zod`), sempre com `mode: "onTouched"`.
- **Testes:** Vitest + React Testing Library (proibido Jest).
- **Widget Embeddable:** `public/widget.js` (JS vanilla leve, sem dependências) + rota `/embed/[publicKey]` renderizada em `<iframe>`.

## Estrutura de Pastas (Arquitetura Baseada em Features)

```text
src/
├── app/                              # Apenas rotas, layouts, templates e páginas (App Router)
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx                # Shell do painel + sino/lista de notificações
│   │   ├── page.tsx                  # Visão geral / redirecionamento
│   │   ├── documents/page.tsx        # Upload de arquivos + status da fila (PENDING/PROCESSING/READY/FAILED)
│   │   ├── widget/page.tsx           # Snippet <script> para copiar + gestão de allowed_origins + preview
│   │   └── conversations/page.tsx    # Histórico de conversas e mensagens (somente leitura)
│   └── embed/
│       └── [publicKey]/page.tsx      # UI isolada do chat exibida dentro do <iframe>
├── features/
│   └── <feature>/                    # auth, documents, widget, conversations, notifications
│       ├── components/
│       ├── actions/                  # 1 arquivo por Server Action de mutação (*-action.ts)
│       ├── services/                 # Leituras (GET) server-side via apiClient (com React.cache() quando compartilhadas)
│       ├── schemas/                  # Schemas Zod da feature
│       ├── types/                    # Entidades e tipos de domínio da feature
│       └── utils/                    # Helpers exclusivos da feature (ex: cookies, formatação)
├── components/
│   └── ui/                           # Componentes primitivos shadcn/ui (Button, Input, Card, Dialog...)
├── lib/
│   ├── utils.ts                      # cn() e utilitários puros globais
│   ├── api-client.ts                 # Cliente HTTP centralizado para o backend NestJS
│   └── env.ts                        # Validação fail-fast de variáveis de ambiente com Zod
└── types/
    └── api.ts                        # Contrato global ApiResponse<T> e PaginationMeta
public/
└── widget.js                         # Script leve que injeta botão flutuante + iframe /embed/[publicKey]
```

## Identidade Visual

- **Tema:** exclusivamente **Light Mode** (não implementar dark mode), com superfícies neutras claras (`bg-background`, `bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`) e uma única cor de destaque.
- **Cor Principal via Token CSS (`--primary`):**
  - Definir a cor de destaque em `src/app/globals.css` usando a variável `--primary` no tom equivalente ao `green-500` (`#22c55e`), exposta no `@theme inline` do Tailwind v4.
  - **Proibido** usar a cor literal do Tailwind (`bg-green-500`, `text-green-500`, `border-green-500`) nos componentes — utilizar sempre os tokens semânticos (`bg-primary`, `text-primary`, `text-primary-foreground`, `border-primary`, `ring-primary`) para manter a cor centralizada em um único lugar.

## Convenções e Regras

1. **Server vs Client:** Server Components por padrão. Usar `'use client'` apenas quando houver estado local (`useState`), efeitos (`useEffect`) ou eventos/interatividade.
2. **Nomenclatura estrita em `kebab-case`:** todos os arquivos, pastas, rotas, componentes, hooks, schemas, actions e utilitários devem usar `kebab-case` (ex: `login-form.tsx`, `upload-document-action.ts`, `api-client.ts`). Proibido PascalCase ou camelCase em nomes de arquivos/pastas.
3. **1 Componente por Arquivo (SRP):** proibido múltiplos componentes no mesmo `.tsx`.
4. **Paths Absolutos:** usar sempre o alias `@/` (ex: `@/components/ui/button`).
5. **Política de `index.ts` (Barrel):**
   - **Permitido APENAS em `types/`.**
   - **Proibido em `components/`, `actions/`, `services/`, `schemas/` e `utils/`** — importar sempre direto do arquivo exato para preservar tree-shaking e performance no Turbopack.
6. **Tipos de Domínio:** entidades ficam em `features/<feature>/types/` (sem sufixos redundantes). Em arquivos `.tsx`, declarar apenas interfaces locais de props.
7. **Componentes Primitivos (`@/components/ui/`):** usar sempre os componentes do shadcn/ui (`Button`, `Input`, `Label`, `Card`, `Dialog`, etc.) em vez de elementos HTML crus estilizados soltos.
8. **Tailwind CSS v4:** sem CSS inline; evitar valores arbitrários no Tailwind (usar apenas se não existir na escala); usar `cn()` para mesclar classes.
9. **Ternários:** permitidos para casos simples; proibido encadear múltiplos ternários.
10. **Formulários:** React Hook Form + Zod (`mode: "onTouched"`), com schemas em `features/<feature>/schemas/`.
11. **Reaproveitamento (`features/*/utils` vs `src/lib`):** helper de uma única regra fica na feature; utilitário compartilhado entre features vai em `src/lib/` (proibido duplicar lógica pura).
12. **Comunicação com a API (`apiClient`, `services/` e `actions/`):** toda chamada ao backend deve usar `@/lib/api-client` — proibido `fetch` solto ou axios. O `apiClient` lê o cookie `access_token` automaticamente (ou aceita `token`), monta `params`, centraliza `try/catch` (erros de conexão e respostas não-JSON) e retorna `ApiResponse<T>` padronizado; não duplicar `try/catch` de rede nas Server Actions.
    - **Leituras (`GET`):** ficam em `features/<feature>/services/` (usar `cache()` do React quando reutilizadas entre layout e page na mesma renderização).
    - **Mutações (`POST`/`PUT`/`PATCH`/`DELETE`):** ficam em `features/<feature>/actions/` (1 arquivo por Server Action com sufixo `-action.ts`), retornando sempre o contrato global `ActionResponse<T>` (`{ success, message, error, data }`).
13. **Contratos `ApiResponse<T>` e `ActionResponse<T>`:** definidos globalmente em `@/types/api` (`success`, `status`, `message`, `error`, `data`, `meta` para API; `success`, `message`, `error`, `data` para Server Actions).
14. **Env Fail-Fast:** validar todas as variáveis de ambiente em `src/lib/env.ts` com Zod; proibido ler `process.env` diretamente nos arquivos.
15. **Erros e Loading:** usar convenções do Next.js (`loading.tsx`, `error.tsx`) e tratar `response.success` retornado pelo `apiClient`.
16. **Testes (Vitest + RTL):**
    - Unitários/integração co-locados (`*.spec.ts` / `*.spec.tsx`) focados em alto retorno: **`src/lib/`** (`api-client.spec.ts`, utilitários puros), **Server Actions** (`*-action.spec.ts`), **services** (`features/*/services/*.spec.ts`), **schemas Zod com regras customizadas** (`refine`/`superRefine`), **Client Components com interação real** (formulários, diálogos, estados de erro/loading) e **layouts/rotas com guard de redirecionamento**.
    - **Evitar ruído:** não criar specs para primitivos `components/ui/*` (shadcn/ui), páginas puramente declarativas/estáticas, schemas Zod triviais sem regras customizadas ou arquivos de `types/`.

## Regras Específicas do MVP

- **Widget Isolado:** `public/widget.js` lê `data-tenant-key` da tag `<script>` e monta apenas o botão flutuante + `<iframe>` apontando para `/embed/<publicKey>`. A rota `/embed/[publicKey]` não herda o layout do painel, mantém o `visitorId` no `localStorage` e envia o header `Content-Security-Policy: frame-ancestors` com as `allowed_origins` do tenant.
- **Histórico Somente Leitura:** a tela `/conversations` apenas exibe as conversas e mensagens — não implementar input de resposta humana.
- **Notificações & Ingestão:** exibir indicador de novas notificações no layout do painel (SSE ou polling leve) e mostrar claramente o status de processamento dos documentos (`PENDING`, `PROCESSING`, `READY`, `FAILED`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
