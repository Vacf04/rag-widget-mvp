# AGENTS.md — Backend (NestJS)

## Stack

- **Framework:** NestJS (TypeScript estrito, DI nativa)
- **Banco & Vetores:** PostgreSQL + `pgvector`
- **ORM:** Drizzle ORM (suporte nativo a `vector` e `cosineDistance`)
- **Filas:** BullMQ + Redis (`@nestjs/bullmq`)
- **IA / RAG:**
  - SDK: Vercel AI SDK (`ai`)
  - Chat / LLM: `@ai-sdk/groq`
  - Embeddings: `@huggingface/transformers` (local, rodando no processo Node/worker)
- **Validação:** `class-validator` + `class-transformer`
- **Testes:** Vitest
- **Storage:** disco local em `uploads/<tenantId>/`

## Arquitetura de Pastas e Módulos

```text
src/
├── common/              # Guards, interceptors, decorators, AllExceptionsFilter, ApiResponseUtil, env.config.ts
├── infra/
│   ├── database/        # DrizzleModule, schema, migrations
│   ├── queues/          # Configuração BullMQ/Redis e constantes de filas
│   └── ai/              # Providers (Groq via Vercel AI SDK + Embeddings Transformers.js)
└── modules/
    ├── auth/            # Cadastro/login (JWT), guard de autenticação (1 conta = 1 tenant)
    ├── tenants/         # Dados do tenant, publicKey e gestão de allowed_origins
    ├── documents/       # Upload local, listagem, remoção e enqueue de ingestão
    ├── rag/             # Worker de ingestão (parse → chunk → embed → pgvector) + busca vetorial
    ├── chat/            # Endpoints públicos do widget (via publicKey) + histórico para o painel
    └── notifications/   # Worker e endpoints de leitura/stream (SSE) de notificações do tenant
```

Cada módulo em `src/modules/<modulo>/` segue a estrutura interna:
- `<modulo>.module.ts`, `<modulo>.controller.ts`, `<modulo>.service.ts` (e `*.processor.ts` quando houver worker BullMQ)
- `dto/`: contratos de entrada validados com `class-validator`
- `interfaces/`: contratos de saída, payloads e tipos de domínio do módulo
- `providers/`: classes `@Injectable()` internas do módulo (DI, estado ou I/O)
- `utils/`: funções puras e validadores/helpers sem DI internos do módulo

## Modelo de Dados (Entidades Core)

- `tenants`: `id`, `name`, `email`, `passwordHash`, `publicKey`, `createdAt`
- `allowed_origins`: `id`, `tenantId`, `origin` (unique por `(tenantId, origin)`), `createdAt`
- `documents`: `id`, `tenantId`, `filename`, `filePath`, `status` (`PENDING` | `PROCESSING` | `READY` | `FAILED`), `errorMessage`, `createdAt`
- `document_chunks`: `id`, `tenantId`, `documentId`, `chunkIndex`, `content`, `embedding` (`vector`), `createdAt`
- `conversations`: `id`, `tenantId`, `visitorId`, `createdAt`, `updatedAt`
- `messages`: `id`, `conversationId`, `tenantId`, `role` (`user` | `assistant`), `content`, `createdAt`
- `notifications`: `id`, `tenantId`, `conversationId`, `read`, `createdAt`

## Convenções e Regras

1. **Multitenancy Obrigatório:** toda leitura, escrita, deleção e busca vetorial DEVE filtrar por `tenantId`. Rotas autenticadas extraem `tenantId` exclusivamente do JWT (nunca confiar em body/query). Rotas públicas do widget resolvem `tenantId` via `publicKey`.
2. **Segurança do Widget:** validar o header `Origin` nas rotas públicas contra `allowed_origins` do tenant (`403` se não autorizado).
3. **Rate Limiting (`@nestjs/throttler` via Redis):**
   - Aplicado globalmente em **todas as rotas**.
   - **Rígido** nas rotas de autenticação (`/auth`).
   - **Bem maior** nas rotas públicas do widget (via `@Throttle(...)`) para suportar múltiplos visitantes sem bloquear uso normal.
4. **Validação de Entrada (`class-validator`):**
   - `ValidationPipe` global com `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`.
   - **Obrigatório `@MaxLength(...)`** em todo campo `string` nos DTOs para prevenir estouro de payload.
5. **Separação de Contratos:** proibido declarar interfaces de retorno ou tipos de domínio dentro de services ou controllers — manter em `src/modules/<modulo>/interfaces/`.
6. **Contrato Universal `ApiResponse<T>` e Erros:**
   - Toda resposta HTTP segue `ApiResponse<T>` (`success`, `status`, `message`, `error`, `data`, `meta` com `PaginationMeta | null`) definido em `src/common/interfaces/api-response.interface.ts`.
   - Todo controller deve retornar exclusivamente via `ApiResponseUtil.success(data, message, status, meta)` — proibido retornar dados crus do service ou montar o envelope manualmente.
   - Em erros, lançar exceções HTTP semânticas do NestJS (`NotFoundException`, `UnauthorizedException`, `BadRequestException`, `ConflictException`); o `AllExceptionsFilter` global formata a saída padronizada.
7. **Env Fail-Fast:** validar todas as variáveis de ambiente no bootstrap (em `src/common/config/env.config.ts`) e ler via `ConfigService`. Proibido acessar `process.env` diretamente com fallbacks (`||`).
8. **DI Limpa:** proibido `@Inject(Classe)` redundante em classes concretas; usar `@Inject(...)` apenas para tokens customizados (`string`/`symbol`, ex: Drizzle/Redis), `forwardRef` ou factory/value providers.
9. **RAG & Filas (BullMQ):**
   - Jobs devem ser **idempotentes** (ao reprocessar um documento, limpar chunks antigos antes de inserir novos) e usar `attempts` + backoff exponencial.
   - Manter o modelo `@huggingface/transformers` carregado como singleton em memória.
   - Na busca vetorial (`pgvector`), filtrar por `tenantId`, aplicar threshold mínimo de similaridade e instruir o LLM a responder apenas com base no contexto recuperado.
10. **Testes (Vitest):**
    - Unitários co-locados (`*.spec.ts` em `src/`) focados em alto retorno: **services** (regras de negócio, erros e isolamento por `tenantId`), **workers/processors** (idempotência, chunking, transições de status), **guards/filters/pipes/interceptors** customizados e **providers/utils** com lógica real.
    - **E2E (`test/*.e2e-spec.ts`):** fluxos críticos ponta a ponta (HTTP → `ValidationPipe` → Guards → Controller → Service → Banco → `AllExceptionsFilter`).
    - **Evitar ruído:** não criar specs para DTOs simples (apenas se houver `@Transform`/`@ValidateIf`/validator customizado), controllers finos já cobertos por E2E, modules, schemas ou interfaces.
11. **Nomenclatura:** arquivos e pastas em `kebab-case` (`*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.processor.ts`).
