# Widget Chat Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/widget-chat/design.md`
**Status**: Done
**Approved**: 2026-12-08 - user: "sim"
**Build**: `cd backend && npm run build && npm run lint; cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint`
**Run backend-unit**: `cd backend && npx vitest run src/common/config/env.config.spec.ts src/modules/rag/vector-search.service.spec.ts src/infra/ai/llm.provider.spec.ts src/modules/chat --reporter=verbose`
**Run backend-e2e**: `cd backend && npx vitest run --config ./vitest.config.e2e.ts test/chat.e2e-spec.ts --reporter=verbose`
**Run frontend-unit**: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npx vitest run src/features/embed src/proxy.spec.ts "src/app/embed" --reporter=verbose`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `backend/AGENTS.md` (rule 10), `frontend/AGENTS.md` (rule 16), `backend/vitest.config.ts`, `backend/vitest.config.e2e.ts`, `frontend/vitest.config.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Backend interfaces / simple DTOs / module wiring | none | Build & lint gate only | `backend/src/**/{interfaces,dto}/*.ts`, `*.module.ts` | `cd backend && npm run build && npm run lint` |
| Backend config / services / providers / utils | unit | All branches; 1:1 to spec ACs; tenant isolation, `READY` filter, `0.35` threshold, Origin rejection, upsert race, prompt/fallback, Groq error handling | `backend/src/**/*.spec.ts` | `cd backend && npm test` |
| Backend HTTP E2E (`/chat/widget/*`) | e2e | All 3 public routes: happy streaming + zero-chunk fallback + history reload + `400` validation + `403` missing/unlisted Origin + `404` unknown `publicKey` + `502`/SSE error without partial persistence | `backend/test/chat.e2e-spec.ts` | `cd backend && npm run test:e2e` |
| Frontend types / static `public/widget.js` | none | Build & lint gate only (manual/walk verification for `widget.js`) | `frontend/src/features/embed/types/*.ts`, `frontend/public/widget.js` | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint` |
| Frontend utils / services / proxy / client components / page | unit | Every spec AC: `visitorId` storage + fallback, CSP header builder + proxy, SSE parser, streaming UI + `"Digitando..."`, empty/loading/populated/error/403/404 states, `postMessage` close | `frontend/src/features/embed/**/*.spec.{ts,tsx}`, `frontend/src/proxy.spec.ts`, `frontend/src/app/embed/**/*.spec.tsx` | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick (Backend) | Backend unit-tested tasks | `cd backend && npm test` |
| Full (Backend) | Backend E2E tasks | `cd backend && npm test && npm run test:e2e` |
| Quick (Frontend) | Frontend unit-tested tasks | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |
| Build | Interface/DTO/types tasks and phase ends | `cd backend && npm run build && npm run lint && npm test && npm run test:e2e && cd ../frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |

---

## Execution Plan

Phases run in order; tasks within a phase run in order.

### Phase 1: Backend RAG Search & Groq AI Provider

```
T1 → T2 → T3 → T4 → T5
```

### Phase 2: Backend Public Widget Chat Module

```
T6 → T7 → T8 → T9 → T10 → T11
```

### Phase 3: Frontend Embed Data Layer & CSP Proxy

```
T12 → T13 → T14 → T15 → T16 → T17 → T18
```

### Phase 4: Frontend Isolated Chat UI & Widget Script

```
T19 → T20 → T21 → T22 → T23 → T24
```

---

## Task Breakdown

### T1: Add optional GROQ_MODEL to EnvConfig

**What**: Add optional `GROQ_MODEL` string property defaulting to `'llama-3.1-8b-instant'` in `EnvConfig` and update `env.config.spec.ts`.
**Where**: `backend/src/common/config/env.config.ts`
**Depends on**: None
**Reuses**: Existing `class-validator` decorators in `backend/src/common/config/env.config.ts`
**Requirement**: CHAT-02

**Done when**:

- [x] `GROQ_MODEL` defaults to `'llama-3.1-8b-instant'` when omitted and accepts a non-empty string override
- [x] Unit tests in `env.config.spec.ts` pass (≥ 2 new cases)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(config): add optional GROQ_MODEL environment variable`

---

### T2: Create vector search interfaces

**What**: Define `VectorSearchChunk` and `VectorSearchOptions` contracts plus `DEFAULT_VECTOR_TOP_K = 5` and `DEFAULT_SIMILARITY_THRESHOLD = 0.35`.
**Where**: `backend/src/modules/rag/interfaces/vector-search.interface.ts`
**Depends on**: T1
**Reuses**: `backend/src/modules/rag/interfaces/ingestion-job.interface.ts` style
**Requirement**: RAG-01, RAG-03

**Done when**:

- [x] `VectorSearchChunk` exposes `id`, `documentId`, `chunkIndex`, `content`, `similarity`
- [x] `DEFAULT_VECTOR_TOP_K` is `5` and `DEFAULT_SIMILARITY_THRESHOLD` is `0.35`
- [x] Gate passes: `cd backend && npm run build && npm run lint`

**Tests**: none
**Gate**: build
**Commit**: `feat(rag): add vector search interfaces and defaults`

---

### T3: Implement VectorSearchService and export from RagModule

**What**: Implement tenant-isolated cosine similarity search over `READY` document chunks in `pgvector` using `EmbeddingProvider` and export `VectorSearchService` from `RagModule`.
**Where**: `backend/src/modules/rag/vector-search.service.ts`
**Depends on**: T2
**Reuses**: `EmbeddingProvider`, `DRIZZLE_DB`, `documentChunks`, `documents`
**Requirement**: RAG-01, RAG-02, RAG-03, RAG-04

**Done when**:

- [x] Generates query embedding via `EmbeddingProvider.embed([query])`
- [x] Filters by `documentChunks.tenantId = tenantId` and `documents.status = 'READY'`
- [x] Filters chunks with similarity `>= 0.35`, orders by cosine distance ascending, limits to `5`
- [x] Returns `[]` cleanly when no chunks match or query is blank
- [x] Exported in `backend/src/modules/rag/rag.module.ts`
- [x] Unit tests in `vector-search.service.spec.ts` pass (≥ 5 tests)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(rag): add tenant-scoped pgvector similarity search service`

---

### T4: Create LLM provider interfaces

**What**: Define `LlmHistoryMessage` and `StreamChatInput` contracts for `LlmProvider`.
**Where**: `backend/src/infra/ai/interfaces/llm.interface.ts`
**Depends on**: T3
**Reuses**: `backend/src/modules/rag/interfaces/vector-search.interface.ts` style
**Requirement**: CHAT-02

**Done when**:

- [x] `LlmHistoryMessage` types `{ role: 'user' | 'assistant'; content: string }`
- [x] `StreamChatInput` types `{ systemPrompt: string; history: LlmHistoryMessage[]; userMessage: string; abortSignal?: AbortSignal }`
- [x] Gate passes: `cd backend && npm run build && npm run lint`

**Tests**: none
**Gate**: build
**Commit**: `feat(ai): add LLM streaming interfaces`

---

### T5: Implement LlmProvider and AiModule with Groq

**What**: Implement `LlmProvider` wrapping `createGroq` and Vercel AI SDK `streamText`, export it from `AiModule`, and cover streaming/abort/model-config in unit tests.
**Where**: `backend/src/infra/ai/llm.provider.ts`
**Depends on**: T4
**Reuses**: `ConfigService<EnvConfig, true>`, `@ai-sdk/groq`, `ai`
**Requirement**: CHAT-02

**Done when**:

- [x] Reads `GROQ_API_KEY` and `GROQ_MODEL` via `ConfigService` (no `process.env`)
- [x] `streamChat` calls `streamText` with `system`, `messages` (`history` + `userMessage`), and `abortSignal`, returning `result.textStream`
- [x] `backend/src/infra/ai/ai.module.ts` exports `LlmProvider`
- [x] Unit tests in `llm.provider.spec.ts` pass (≥ 3 tests)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(ai): add Groq LlmProvider and AiModule`

---

### T6: Create chat domain interfaces

**What**: Define `WidgetConfigPublicView`, `WidgetMessageView`, `WidgetHistoryView`, `WidgetSseEvent`, `PreparedWidgetReply`, and `PersistMessagePairInput`.
**Where**: `backend/src/modules/chat/interfaces/chat.interface.ts`
**Depends on**: None
**Reuses**: `backend/src/modules/tenants/interfaces/tenant-widget.interface.ts` style
**Requirement**: CHAT-01, CHAT-05, CHAT-06

**Done when**:

- [x] `WidgetConfigPublicView` contains only `tenantName` and `allowedOrigins` (no `tenantId`, `email`, or `passwordHash`)
- [x] `WidgetSseEvent` discriminates `delta`, `done`, and `error` events
- [x] Gate passes: `cd backend && npm run build && npm run lint`

**Tests**: none
**Gate**: build
**Commit**: `feat(chat): add public widget chat interfaces`

---

### T7: Create SendWidgetMessageDto

**What**: DTO validating `visitorId` (`@IsString`, `@IsNotEmpty`, `@MaxLength(128)`) and `message` (`@IsString`, `@IsNotEmpty`, `@MaxLength(2000)`) with trim transform.
**Where**: `backend/src/modules/chat/dto/send-widget-message.dto.ts`
**Depends on**: T6
**Reuses**: `backend/src/modules/tenants/dto/create-allowed-origin.dto.ts` convention
**Requirement**: CHAT-01

**Done when**:

- [x] Trims whitespace before validation so whitespace-only `message` or `visitorId` fails `400`
- [x] Enforces `@MaxLength(128)` on `visitorId` and `@MaxLength(2000)` on `message`
- [x] Unit tests in `send-widget-message.dto.spec.ts` pass (≥ 4 tests)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(chat): add SendWidgetMessageDto with trim and length bounds`

---

### T8: Create GetWidgetMessagesQueryDto

**What**: Query DTO validating `visitorId` (`@IsString`, `@IsNotEmpty`, `@MaxLength(128)`) with trim transform.
**Where**: `backend/src/modules/chat/dto/get-widget-messages-query.dto.ts`
**Depends on**: T7
**Reuses**: `SendWidgetMessageDto` trim transform convention
**Requirement**: CHAT-05

**Done when**:

- [x] Trims `visitorId` and rejects missing, blank, or `> 128` char values
- [x] Unit tests in `get-widget-messages-query.dto.spec.ts` pass (≥ 3 tests)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(chat): add GetWidgetMessagesQueryDto`

---

### T9: Implement RAG prompt builder and fallback constant

**What**: Pure `buildRagSystemPrompt(chunks)` helper and `NO_CONTEXT_FALLBACK_MESSAGE` constant instructing Groq to answer strictly from retrieved chunks.
**Where**: `backend/src/modules/chat/utils/rag-prompt.ts`
**Depends on**: T8
**Reuses**: `VectorSearchChunk`
**Requirement**: CHAT-02, CHAT-03

**Done when**:

- [x] `NO_CONTEXT_FALLBACK_MESSAGE` equals `"Desculpe, não encontrei informações suficientes na base de conhecimento para responder a essa pergunta."`
- [x] `buildRagSystemPrompt(chunks)` embeds chunk contents with grounding instructions to never invent facts outside context
- [x] Unit tests in `rag-prompt.spec.ts` pass (≥ 3 tests)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(chat): add RAG system prompt builder and fallback message`

---

### T10: Implement ChatService

**What**: Implement `getPublicWidgetConfig`, `getVisitorHistory`, `prepareWidgetReply` (tenant resolution, literal Origin validation, conflict-safe conversation upsert, last-6 history fetch, RAG search), and transactional `persistMessagePair`.
**Where**: `backend/src/modules/chat/chat.service.ts`
**Depends on**: T9
**Reuses**: `DRIZZLE_DB`, `VectorSearchService`, `normalizeAllowedOrigin`, `buildRagSystemPrompt`
**Requirement**: CHAT-01, CHAT-02, CHAT-03, CHAT-04, CHAT-05, CHAT-06, CHAT-07, CHAT-08

**Done when**:

- [x] Throws `NotFoundException` (`404`) when `publicKey` does not exist
- [x] Throws `ForbiddenException` (`403`) and logs warning when `Origin` is missing or not in tenant's `allowed_origins`
- [x] Uses `onConflictDoNothing` + select for `(tenantId, visitorId)` conversation upsert
- [x] Loads at most the last `6` persisted messages in chronological order as LLM history
- [x] Returns `mode: 'fallback'` when vector search returns `[]` and `mode: 'llm'` when chunks exist
- [x] `persistMessagePair` inserts `user` and `assistant` messages and updates `conversations.updatedAt` in a transaction
- [x] Unit tests in `chat.service.spec.ts` pass (≥ 10 tests)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(chat): implement ChatService with origin validation and RAG orchestration`

---

### T11: Implement ChatController, ChatModule, AppModule wiring, and E2E tests

**What**: Implement `@Public()` `ChatController` with `@Throttle({ default: { ttl: 60_000, limit: 300 } })`, SSE streaming with abort/error handling, `ChatModule`, `AppModule` registration, and comprehensive E2E tests.
**Where**: `backend/src/modules/chat/chat.controller.ts`
**Depends on**: T10
**Reuses**: `ChatService`, `LlmProvider`, `ApiResponseUtil`, `@Public()`, `@Throttle()`
**Requirement**: CHAT-01, CHAT-02, CHAT-03, CHAT-04, CHAT-05, CHAT-06, CHAT-07, CHAT-08, CHAT-09

**Done when**:

- [x] `GET /chat/widget/:publicKey/config` and `GET /chat/widget/:publicKey/messages` return `ApiResponse<T>` via `ApiResponseUtil.success`
- [x] `POST /chat/widget/:publicKey/messages` validates before flushing SSE headers, streams `delta` + `done` (or `error` on mid-stream Groq failure without persisting partial text), and aborts upstream stream on client disconnect
- [x] `ChatModule` and `AiModule` registered in `backend/src/app.module.ts`
- [x] E2E tests in `backend/test/chat.e2e-spec.ts` pass (≥ 9 tests covering all routes, streaming, fallback, history, 400, 403, 404, Groq error)
- [x] Gate passes: `cd backend && npm test && npm run test:e2e`

**Tests**: e2e
**Gate**: full
**Commit**: `feat(chat): add public widget chat controller, module wiring, and E2E tests`

---

### T12: Create frontend embed domain types

**What**: Define `EmbedConfig`, `EmbedMessage`, `EmbedSseEvent`, and `EmbedChatState` types.
**Where**: `frontend/src/features/embed/types/index.ts`
**Depends on**: None
**Reuses**: `frontend/src/features/widget/types/index.ts` style
**Requirement**: EMBED-01, EMBED-02, EMBED-06

**Done when**:

- [x] Types match backend `WidgetConfigPublicView`, `WidgetMessageView`, and `WidgetSseEvent` contracts
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint`

**Tests**: none
**Gate**: build
**Commit**: `feat(embed): add widget embed domain types`

---

### T13: Implement visitorId persistence utility

**What**: `getOrCreateVisitorId(publicKey)` reading/saving `rag_widget_visitor_<publicKey>` in `localStorage` with an in-memory fallback when `localStorage` throws.
**Where**: `frontend/src/features/embed/utils/visitor-id.ts`
**Depends on**: T12
**Reuses**: Web Crypto `crypto.randomUUID()` with fallback generator
**Requirement**: EMBED-02

**Done when**:

- [x] Persists and reuses the same ID per `publicKey` in `localStorage`
- [x] Falls back to an in-memory session ID without throwing when `localStorage` access fails
- [x] Unit tests in `visitor-id.spec.ts` pass (≥ 4 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add visitorId localStorage utility with in-memory fallback`

---

### T14: Implement frame-ancestors CSP builder utility

**What**: Pure `buildFrameAncestorsCsp(allowedOrigins: string[]): string` producing `frame-ancestors <origins>` or `frame-ancestors 'none'` when empty.
**Where**: `frontend/src/features/embed/utils/csp.ts`
**Depends on**: T13
**Reuses**: None
**Requirement**: EMBED-01

**Done when**:

- [x] Returns `"frame-ancestors 'none'"` for empty list
- [x] Joins valid origins separated by spaces (`"frame-ancestors https://a.com http://localhost:3000"`)
- [x] Unit tests in `csp.spec.ts` pass (≥ 3 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add Content-Security-Policy frame-ancestors builder`

---

### T15: Implement incremental SSE stream parser

**What**: Pure `parseSseStream(stream, onEvent)` decoding chunked `ReadableStream<Uint8Array>` frames into typed `EmbedSseEvent` objects (`delta`, `done`, `error`).
**Where**: `frontend/src/features/embed/utils/sse-parser.ts`
**Depends on**: T14
**Reuses**: `EmbedSseEvent` from `frontend/src/features/embed/types/index.ts`
**Requirement**: EMBED-06, EMBED-07

**Done when**:

- [x] Handles events split across arbitrary byte chunks and multiple events in one chunk
- [x] Dispatches `delta`, `done`, and `error` events in order
- [x] Unit tests in `sse-parser.spec.ts` pass (≥ 4 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add incremental SSE stream parser`

---

### T16: Implement getEmbedConfig server service

**What**: Cached server-side read calling `GET /chat/widget/:publicKey/config` via `apiClient`.
**Where**: `frontend/src/features/embed/services/get-embed-config.ts`
**Depends on**: T15
**Reuses**: `apiClient` from `@/lib/api-client`, `React.cache`
**Requirement**: EMBED-01

**Done when**:

- [x] Calls `apiClient.get<EmbedConfig>('/chat/widget/${encodeURIComponent(publicKey)}/config')`
- [x] Returns `ApiResponse<EmbedConfig>` cleanly for 200 and 404/error responses
- [x] Unit tests in `get-embed-config.spec.ts` pass (≥ 3 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add getEmbedConfig server service`

---

### T17: Implement embedChatClient for history and SSE streaming

**What**: Client service exposing `getEmbedMessages(publicKey, visitorId)` (via `apiClient`) and `streamEmbedMessage(publicKey, body, onEvent, signal)` (via streaming `fetch` + `parseSseStream`).
**Where**: `frontend/src/features/embed/services/embed-chat-client.ts`
**Depends on**: T16
**Reuses**: `apiClient`, `env.NEXT_PUBLIC_API_URL`, `parseSseStream`
**Requirement**: EMBED-02, EMBED-06, EMBED-07

**Done when**:

- [x] `getEmbedMessages` calls `apiClient.get` with `visitorId` query param
- [x] `streamEmbedMessage` sends `POST` JSON, distinguishes `403`/`404`/other HTTP errors from `200` SSE stream, and forwards parsed SSE events
- [x] Unit tests in `embed-chat-client.spec.ts` pass (≥ 5 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add embedChatClient for history and SSE streaming`

---

### T18: Implement Next.js 16 proxy for dynamic CSP frame-ancestors

**What**: `frontend/src/proxy.ts` matching `/embed/:publicKey*` that fetches tenant `allowedOrigins` and sets `Content-Security-Policy` via `buildFrameAncestorsCsp`.
**Where**: `frontend/src/proxy.ts`
**Depends on**: T17
**Reuses**: `getEmbedConfig`, `buildFrameAncestorsCsp`
**Requirement**: EMBED-01

**Done when**:

- [x] Sets `Content-Security-Policy: frame-ancestors <origins>` when tenant has allowed origins
- [x] Sets `Content-Security-Policy: frame-ancestors 'none'` when tenant has zero origins, is not found, or backend fails
- [x] Unit tests in `frontend/src/proxy.spec.ts` pass (≥ 4 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add Next.js proxy setting CSP frame-ancestors header`

---

### T19: Create EmbedChatHeader component

**What**: Light-mode `--primary` chat header showing tenant name, subtitle, and close (`X`) button posting `{ type: 'rag-widget:close' }` to `window.parent`.
**Where**: `frontend/src/features/embed/components/embed-chat-header.tsx`
**Depends on**: None
**Reuses**: `Button`, `X` icon, `WidgetPreviewCard` header tokens
**Requirement**: EMBED-08, EMBED-09

**Done when**:

- [x] Renders tenant name and subtitle with `bg-primary text-primary-foreground`
- [x] Clicking close button calls `window.parent.postMessage({ type: 'rag-widget:close' }, '*')`
- [x] Unit tests in `embed-chat-header.spec.tsx` pass (≥ 2 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add EmbedChatHeader component with close postMessage`

---

### T20: Create EmbedMessageList component

**What**: Vertically scrollable message list rendering loading skeleton/state, empty welcome bubble, chronological user/assistant bubbles, live streaming bubble (`"Digitando..."` before first token), and auto-scroll.
**Where**: `frontend/src/features/embed/components/embed-message-list.tsx`
**Depends on**: T19
**Reuses**: `cn`, `WidgetPreviewCard` bubble tokens (`bg-primary`, `bg-muted`)
**Requirement**: EMBED-03, EMBED-04, EMBED-05, EMBED-06, EMBED-08

**Done when**:

- [x] Shows loading state while `isLoadingHistory` is true
- [x] Shows `"Olá! Como posso ajudar você hoje?"` when loaded with zero messages
- [x] Renders user bubbles with `bg-primary text-primary-foreground` and assistant bubbles with `bg-muted text-foreground`
- [x] Shows `"Digitando..."` while streaming before first token, then renders streaming text live
- [x] Unit tests in `embed-message-list.spec.tsx` pass (≥ 5 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add EmbedMessageList component with streaming state`

---

### T21: Create EmbedChatComposer component

**What**: Message input + send button form (`Enter` submits, blocks empty/whitespace, `maxLength={2000}`, disabled when `disabled` prop is true).
**Where**: `frontend/src/features/embed/components/embed-chat-composer.tsx`
**Depends on**: T20
**Reuses**: `Input`, `Button`, `Send` icon
**Requirement**: EMBED-06, EMBED-07, EMBED-08

**Done when**:

- [x] Disables submit button when input is empty or whitespace-only
- [x] Calls `onSend(trimmedText)` and clears input on submit / `Enter`
- [x] Disables input and button while `disabled` is true
- [x] Unit tests in `embed-chat-composer.spec.tsx` pass (≥ 4 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add EmbedChatComposer component`

---

### T22: Create EmbedChat orchestrator component

**What**: Client orchestrator wiring `getOrCreateVisitorId`, initial history load, live SSE streaming send, recoverable error banner with retry, and `403` unauthorized-origin lock state inside a full-height flex layout (`h-dvh`).
**Where**: `frontend/src/features/embed/components/embed-chat.tsx`
**Depends on**: T21
**Reuses**: `EmbedChatHeader`, `EmbedMessageList`, `EmbedChatComposer`, `getOrCreateVisitorId`, `embedChatClient`
**Requirement**: EMBED-02, EMBED-03, EMBED-04, EMBED-05, EMBED-06, EMBED-07, EMBED-08, EMBED-09

**Done when**:

- [x] Loads history on mount with `visitorId` and displays messages or welcome state
- [x] Appends user message immediately on send, streams `delta` tokens live, finalizes on `done`, and re-enables composer
- [x] Displays `"Este site não está autorizado a usar este chat."` and disables input on `403`
- [x] Displays recoverable error banner with retry button on stream/network error without keeping empty assistant bubble
- [x] Unit tests in `embed-chat.spec.tsx` pass (≥ 6 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add EmbedChat orchestrator component`

---

### T23: Create isolated /embed/[publicKey] page

**What**: Server Component route `/embed/[publicKey]` outside `(dashboard)` loading `getEmbedConfig`, rendering `"Assistente indisponível."` when not found, otherwise rendering `<EmbedChat />`.
**Where**: `frontend/src/app/embed/[publicKey]/page.tsx`
**Depends on**: T22
**Reuses**: `getEmbedConfig`, `EmbedChat`
**Requirement**: EMBED-01

**Done when**:

- [x] Renders `<EmbedChat publicKey={publicKey} tenantName={config.tenantName} />` when config succeeds
- [x] Renders `"Assistente indisponível."` when tenant is not found or API fails
- [x] Unit tests in `frontend/src/app/embed/[publicKey]/page.spec.tsx` pass (≥ 2 tests)
- [x] Gate passes: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(embed): add isolated /embed/[publicKey] page`

---

### T24: Handle iframe close postMessage in public/widget.js

**What**: Add `window.addEventListener('message', ...)` in `frontend/public/widget.js` verifying `event.origin === baseUrl` and `event.data.type === 'rag-widget:close'` to hide the iframe and reset `isOpen`.
**Where**: `frontend/public/widget.js`
**Depends on**: T23
**Reuses**: Existing `isOpen` and `iframe` state in `frontend/public/widget.js`
**Requirement**: EMBED-09

**Done when**:

- [x] Receiving `{ type: 'rag-widget:close' }` from `baseUrl` sets `isOpen = false` and `iframe.style.display = 'none'`
- [x] Messages from other origins or with other payloads are ignored
- [x] Gate passes: `cd backend && npm run build && npm run lint && npm test && npm run test:e2e && cd ../frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test`

**Tests**: none
**Gate**: build
**Commit**: `feat(widget): handle close postMessage from embed iframe`

---

## Checks

**C1** - Vector search generates a 384-dim query embedding and returns at most 5 chunks ordered by ascending cosine distance (RAG-01, AC 1)
Proof: run backend-unit | ✓ VectorSearchService > embeds query and returns at most 5 chunks ordered by distance

**C2** - Vector search filters strictly by `tenantId` and `documents.status = 'READY'` (RAG-02, AC 2)
Proof: run backend-unit | ✓ VectorSearchService > filters by tenantId and READY document status

**C3** - Vector search excludes chunks with cosine similarity below `0.35` (RAG-03, AC 3)
Proof: run backend-unit | ✓ VectorSearchService > excludes chunks with similarity below 0.35

**C4** - Vector search returns an empty array without throwing when no chunks match or query is blank (RAG-04, AC 4)
Proof: run backend-unit | ✓ VectorSearchService > returns empty array when no chunks match

**C5** - `POST /chat/widget/:publicKey/messages` resolves tenant, validates Origin/DTO, and responds `200 OK` with `text/event-stream` (CHAT-01, AC 1)
Proof: run backend-e2e | ✓ Widget Chat (e2e) > streams RAG-grounded answer as SSE delta and done events

**C6** - When chunks match, Groq `streamText` receives grounded system prompt, up to last 6 history messages, and streams `delta` + `done` (CHAT-02, AC 2)
Proof: run backend-unit | ✓ ChatService > prepares LLM reply with grounded prompt and last 6 history messages

**C7** - When 0 chunks match, Groq is skipped, fixed fallback message is streamed via SSE, and both messages persist (CHAT-03, AC 3)
Proof: run backend-e2e | ✓ Widget Chat (e2e) > streams fixed fallback without calling LLM when no chunks match

**C8** - Completed reply persists both `user` and `assistant` messages and updates `conversations.updatedAt` (CHAT-04, AC 4)
Proof: run backend-unit | ✓ ChatService > persists user and assistant messages and updates conversation timestamp

**C9** - `GET /chat/widget/:publicKey/messages?visitorId=...` returns chronological history in `ApiResponse<T>` or empty array for new visitor (CHAT-05, AC 5)
Proof: run backend-e2e | ✓ Widget Chat (e2e) > returns chronological visitor history and empty list for new visitor

**C10** - `GET /chat/widget/:publicKey/config` returns only `tenantName` and `allowedOrigins` without leaking internal tenant fields (CHAT-06, AC 6)
Proof: run backend-e2e | ✓ Widget Chat (e2e) > returns public widget config without sensitive tenant fields

**C11** - Unknown `publicKey` returns `404 Not Found` on public widget endpoints (CHAT-07, AC 7)
Proof: run backend-e2e | ✓ Widget Chat (e2e) > returns 404 for unknown publicKey

**C12** - Missing or unlisted `Origin` header returns `403 Forbidden` on message endpoints (CHAT-08, AC 8)
Proof: run backend-e2e | ✓ Widget Chat (e2e) > returns 403 when Origin header is missing or not allowed

**C13** - Public widget chat controller configures `@Throttle` with `limit: 300` and `ttl: 60000` (CHAT-09, AC 9)
Proof: run backend-e2e | ✓ Widget Chat (e2e) > applies widget rate limit metadata on public endpoints

**C14** - Mid-stream Groq error emits SSE `error` event and does not persist a partial assistant message (CHAT-02, Edge Case)
Proof: run backend-e2e | ✓ Widget Chat (e2e) > emits SSE error without persisting partial assistant message on LLM failure

**C15** - Next.js proxy sets `Content-Security-Policy: frame-ancestors` from tenant `allowedOrigins` or `'none'` when empty/not found, and `/embed/[publicKey]` renders isolated chat or unavailable state (EMBED-01, AC 1)
Proof: run frontend-unit | ✓ proxy > sets CSP frame-ancestors header from tenant allowed origins

**C16** - Embed page renders `"Assistente indisponível."` when `publicKey` does not exist (EMBED-01, Edge Case)
Proof: run frontend-unit | ✓ EmbedPage > renders unavailable state when tenant config is not found

**C17** - `visitorId` persists in `localStorage` scoped by `publicKey` and falls back to in-memory ID when `localStorage` throws (EMBED-02, AC 2)
Proof: run frontend-unit | ✓ visitorId utility > falls back to in-memory id when localStorage throws

**C18** - Widget UI shows loading state and disables submission while initial history loads (EMBED-03, AC 3)
Proof: run frontend-unit | ✓ EmbedChat > shows loading state and disables composer while fetching history

**C19** - Widget UI displays welcome bubble `"Olá! Como posso ajudar você hoje?"` when history is empty (EMBED-04, AC 4)
Proof: run frontend-unit | ✓ EmbedMessageList > renders welcome bubble when history is empty

**C20** - Widget UI renders prior messages chronologically with distinct user/assistant styles (EMBED-05, AC 5)
Proof: run frontend-unit | ✓ EmbedMessageList > renders user and assistant messages in chronological order

**C21** - Submitting a message appends it immediately, shows `"Digitando..."`, streams `delta` tokens live, and re-enables composer on `done` (EMBED-06, EMBED-07, AC 6-7)
Proof: run frontend-unit | ✓ EmbedChat > streams assistant tokens live and re-enables composer on done

**C22** - Widget UI locks input and displays unauthorized-origin message on `403`, and offers retry on stream error (EMBED-06, Edge Case)
Proof: run frontend-unit | ✓ EmbedChat > displays unauthorized origin message on 403 and retry banner on stream error

**C23** - Embed chat uses fixed header and composer with scrollable message region for narrow viewports (EMBED-08, AC 8)
Proof: run frontend-unit | ✓ EmbedChat > keeps header and composer outside the scrollable message list

**C24** - Clicking header close button sends `postMessage({ type: 'rag-widget:close' }, '*')` to parent window (EMBED-09, AC 9)
Proof: run frontend-unit | ✓ EmbedChatHeader > posts rag-widget:close message to parent on close click

---

## Handoff

**Settled mid-build:** none
**Dispatched:** batch-1 (Phase 1: T1-T5) at HEAD `e465ece` returned (`f740f79`); batch-2 (Phase 2: T6-T11) at HEAD `f740f79` returned (`3f6c285`); batch-3 (Phase 3: T12-T18) at HEAD `3f6c285` returned (`e8622e4`); batch-4 (Phase 4: T19-T24) at HEAD `e8622e4` returned (`f9d3554`); verifier at HEAD `a2ea5fe` returned (`verification.md`, findings closed in `ecdca87`)
**Walked:** Browser walk handed to user (no headless browser tool and local postgres port 5432 occupied by another container). User walk steps: (1) start `docker compose -f docker-compose.dev.yml up -d`, backend (`npm run start:dev`) and frontend (`npm run dev`); (2) sign in at `http://localhost:3000/login`, upload a PDF/TXT in `/documents` until `READY`, register `http://localhost:3000` in `/widget` `allowed_origins` and copy `publicKey`; (3) open `http://localhost:3000/embed/<publicKey>` to verify welcome state, live streaming reply, zero-chunk fallback, history restore on reload, and `X` close postMessage via `widget.js`.

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4

Phase 1:  T1 → T2 → T3 → T4 → T5
Phase 2:  T6 → T7 → T8 → T9 → T10 → T11
Phase 3:  T12 → T13 → T14 → T15 → T16 → T17 → T18
Phase 4:  T19 → T20 → T21 → T22 → T23 → T24
```
