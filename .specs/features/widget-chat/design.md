# Widget Chat Design

**Spec**: `.specs/features/widget-chat/spec.md`
**Status**: Approved

---

## Architecture Overview

The feature spans four layers while keeping strict multitenant isolation (`tenantId` always derived from `publicKey`, never from request body/query) and keeping all business rules in testable backend services and frontend feature utilities:

1. **Vector Retrieval (`backend/src/modules/rag/`)**: `VectorSearchService` embeds the visitor's question using the existing singleton `EmbeddingProvider` (`paraphrase-multilingual-MiniLM-L12-v2`, 384 dims) and queries `document_chunks` inner-joined with `documents` (`status = 'READY'`), filtered by `tenantId`, ordered by cosine distance (`<=>`), thresholded at similarity `>= 0.35`, limit `5`.
2. **LLM Infrastructure (`backend/src/infra/ai/`)**: `AiModule` exports `LlmProvider`, wrapping `createGroq({ apiKey })` and Vercel AI SDK `streamText` with `GROQ_MODEL` (default `llama-3.1-8b-instant`). Exposing a single injectable provider makes Groq cleanly mockable in unit and E2E tests.
3. **Public Widget Chat API (`backend/src/modules/chat/`)**:
   - `GET /chat/widget/:publicKey/config` — public server-to-server lookup returning `{ tenantName, allowedOrigins }` for Next.js CSP headers.
   - `GET /chat/widget/:publicKey/messages?visitorId=...` — validates `Origin` literally against `allowed_origins` (`403`), returns chronological history via `ApiResponseUtil.success(...)`.
   - `POST /chat/widget/:publicKey/messages` — validates `Origin` (`403`) and DTO (`400`), resolves tenant (`404`), upserts conversation `(tenantId, visitorId)`, loads last `6` messages, runs `VectorSearchService.search`, and **only then** flushes `200 OK` SSE headers (`text/event-stream`). Pre-stream errors flow through `AllExceptionsFilter`. If 0 chunks match, streams the deterministic fallback message without calling Groq; otherwise streams `LlmProvider.streamChat`. On non-empty completion, persists `user` + `assistant` messages atomically in a transaction and emits `done`.
4. **Isolated Widget Frontend (`frontend/src/app/embed/[publicKey]/`, `frontend/src/features/embed/`, `frontend/src/proxy.ts`, `frontend/public/widget.js`)**:
   - Next.js 16 `src/proxy.ts` intercepts `/embed/:publicKey*`, fetches allowed origins from `/chat/widget/:publicKey/config`, and sets `Content-Security-Policy: frame-ancestors ...` (or `'none'` if empty/not found).
   - `/embed/[publicKey]/page.tsx` sits outside `(dashboard)` so it never inherits the dashboard shell.
   - `EmbedChat` manages `visitorId` in `localStorage` (with in-memory fallback), loads history, streams SSE tokens incrementally via a pure `parseSseStream` utility, handles `403`/network/stream errors, and notifies `widget.js` via `postMessage` when the close button is clicked.

```mermaid
sequenceDiagram
    participant Host as Client Website (widget.js)
    participant Proxy as Next.js Proxy (src/proxy.ts)
    participant Embed as /embed/[publicKey] (EmbedChat)
    participant API as NestJS ChatController / ChatService
    participant RAG as VectorSearchService + pgvector
    participant Groq as LlmProvider (@ai-sdk/groq)

    Host->>Proxy: GET /embed/<publicKey> (iframe)
    Proxy->>API: GET /chat/widget/<publicKey>/config
    API-->>Proxy: ApiResponse { tenantName, allowedOrigins }
    Proxy-->>Host: 200 HTML + CSP: frame-ancestors <allowedOrigins>

    Embed->>API: GET /chat/widget/<publicKey>/messages?visitorId=... (Origin header)
    API-->>Embed: ApiResponse { conversationId, tenantName, messages }

    Embed->>API: POST /chat/widget/<publicKey>/messages (Origin header, visitorId, message)
    API->>API: Validate publicKey (404), Origin (403), upsert conversation
    API->>RAG: search(tenantId, message)
    RAG-->>API: top-K READY chunks (similarity >= 0.35)
    alt chunks.length === 0
        API-->>Embed: SSE delta (fixed fallback) + done
        API->>API: Persist user + fallback assistant messages
    else chunks.length > 0
        API->>Groq: streamText(systemPrompt + chunks, last 6 msgs, message)
        loop each token
            Groq-->>API: text delta
            API-->>Embed: SSE delta { text }
        end
        API->>API: Persist user + full assistant messages (tx)
        API-->>Embed: SSE done { conversationId, messageId, content }
    end
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `EmbeddingProvider` | `backend/src/modules/rag/providers/embedding.provider.ts` | Inject into `VectorSearchService` to embed visitor queries with the exact same 384-dim model used during ingestion |
| `normalizeAllowedOrigin` | `backend/src/modules/tenants/utils/origin-validator.ts` | Reuse to normalize incoming `Origin` headers before comparing against stored `allowed_origins` |
| `DRIZZLE_DB` & schema | `backend/src/infra/database/database.module.ts`, `schema.ts` | Query `tenants`, `allowedOrigins`, `documents`, `documentChunks`, `conversations`, `messages` (already have HNSW & unique indexes) |
| `@Public()` & `ApiResponseUtil` | `backend/src/common/decorators/public.decorator.ts`, `utils/response.util.ts` | Mark public widget endpoints and wrap JSON responses |
| `EnvConfig` | `backend/src/common/config/env.config.ts` | Add optional `GROQ_MODEL` with default `'llama-3.1-8b-instant'` |
| `apiClient` & `env` | `frontend/src/lib/api-client.ts`, `frontend/src/lib/env.ts` | Reuse for `GET /chat/widget/:publicKey/config` and `GET /chat/widget/:publicKey/messages` |
| `Button`, `Input`, `cn` | `frontend/src/components/ui/`, `frontend/src/lib/utils.ts` | Build isolated chat UI matching `widget-preview-card.tsx` light-mode `--primary` design |

### Integration Points

| System | Integration Method |
| --- | --- |
| `RagModule` | Export `VectorSearchService` so `ChatModule` can import `RagModule` |
| `AppModule` | Register `AiModule` and `ChatModule` |
| `frontend/public/widget.js` | Add `message` event listener to close iframe when `/embed/[publicKey]` posts `{ type: 'rag-widget:close' }` |

---

## Components

### `VectorSearchService`
- **Purpose**: Retrieve top-K tenant-isolated `READY` document chunks above cosine similarity threshold `0.35`.
- **Location**: `backend/src/modules/rag/vector-search.service.ts`
- **Interfaces**:
  - `search(tenantId: string, query: string, options?: VectorSearchOptions): Promise<VectorSearchChunk[]>`
- **Dependencies**: `DRIZZLE_DB`, `EmbeddingProvider`
- **Reuses**: `EmbeddingProvider.embed([query])`, `cosineDistance` from `drizzle-orm`

### `LlmProvider` (`AiModule`)
- **Purpose**: Encapsulate Groq LLM streaming via Vercel AI SDK (`ai` + `@ai-sdk/groq`).
- **Location**: `backend/src/infra/ai/llm.provider.ts`, `backend/src/infra/ai/ai.module.ts`
- **Interfaces**:
  - `streamChat(input: StreamChatInput): AsyncIterable<string>`
- **Dependencies**: `ConfigService<EnvConfig, true>`
- **Reuses**: `EnvConfig` (`GROQ_API_KEY`, `GROQ_MODEL`)

### `ChatService` & `ChatController` (`ChatModule`)
- **Purpose**: Validate widget `publicKey` + `Origin`, manage visitor conversations/messages, orchestrate RAG + Groq streaming or deterministic fallback, and serve SSE/JSON responses.
- **Location**: `backend/src/modules/chat/`
- **Interfaces**:
  - `getPublicWidgetConfig(publicKey: string): Promise<WidgetConfigPublicView>`
  - `getVisitorHistory(publicKey: string, origin: string | undefined, visitorId: string): Promise<WidgetHistoryView>`
  - `prepareWidgetReply(publicKey: string, origin: string | undefined, dto: SendWidgetMessageDto): Promise<PreparedWidgetReply>`
  - `persistMessagePair(input: PersistMessagePairInput): Promise<PersistedAssistantMessage>`
- **Dependencies**: `DRIZZLE_DB`, `VectorSearchService`, `LlmProvider`
- **Reuses**: `normalizeAllowedOrigin`, `@Public()`, `@Throttle()`, `ApiResponseUtil`

### Frontend Embed Feature (`frontend/src/features/embed/` + `src/proxy.ts` + `src/app/embed/[publicKey]/page.tsx`)
- **Purpose**: Deliver isolated `/embed/[publicKey]` chat UI with dynamic `CSP: frame-ancestors`, `localStorage` `visitorId`, history load, SSE streaming, and error recovery.
- **Location**:
  - `frontend/src/proxy.ts`
  - `frontend/src/app/embed/[publicKey]/page.tsx`
  - `frontend/src/features/embed/{types,utils,services,components}/`
- **Interfaces**:
  - `getEmbedConfig(publicKey: string)`
  - `getEmbedMessages(publicKey: string, visitorId: string)`
  - `streamEmbedMessage(publicKey: string, payload, callbacks, signal)`
  - `buildFrameAncestorsCsp(allowedOrigins: string[]): string`
  - `parseSseStream(stream: ReadableStream<Uint8Array>, onEvent: (event: EmbedSseEvent) => void): Promise<void>`
- **Dependencies**: `apiClient`, `env`, shadcn/ui primitives
- **Reuses**: `WidgetPreviewCard` visual tokens (`bg-primary`, `text-primary-foreground`, `bg-muted`, `border-border`)

---

## Data Models

Existing PostgreSQL tables in `backend/src/infra/database/schema.ts` require **no schema migration**:
- `conversations (id, tenant_id, visitor_id, created_at, updated_at)` with `uniqueIndex(tenant_id, visitor_id)`
- `messages (id, conversation_id, tenant_id, role, content, created_at)`
- `document_chunks (id, tenant_id, document_id, chunk_index, content, embedding vector(384), created_at)`

### SSE Wire Protocol (`POST /chat/widget/:publicKey/messages`)

```typescript
type WidgetSseEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; conversationId: string; messageId: string; content: string }
  | { type: 'error'; message: string };
```

Each event is emitted as `event: <type>\ndata: <json>\n\n`.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Unknown `publicKey` | `NotFoundException` (`404`) on API; `page.tsx` renders unavailable card; `proxy.ts` sets `frame-ancestors 'none'` | Sees `"Assistente indisponível."` |
| Missing or unlisted `Origin` | `ForbiddenException` (`403`) + warning log on API | Sees `"Este site não está autorizado a usar este chat."` with input disabled |
| Empty or >2000 char `message` / invalid `visitorId` | `ValidationPipe` (`400`) on API; UI blocks empty submit and sets `maxLength={2000}` | Cannot submit empty message; receives clear error if rejected |
| Groq API failure or timeout | Caught in controller stream loop; logged without API key; emits SSE `error` event (or `502` pre-stream); does NOT persist partial assistant message | Sees recoverable error banner with `"Tentar novamente"` button |
| Client disconnects mid-stream | Express `req.on('close')` aborts `AbortController` passed to `streamText`; skips DB persistence | Clean resource release, no partial message stored |
| `localStorage` blocked in third-party iframe | `try/catch` in `getOrCreateVisitorId` falls back to session-scoped in-memory ID | Chat continues working for the current session |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| `apiClient` only parses JSON responses, not `text/event-stream` | `frontend/src/lib/api-client.ts` | Cannot stream SSE tokens through `apiClient.post()` | Keep JSON calls (`config`, `messages` GET) on `apiClient`, and isolate the single streaming `fetch` call inside `frontend/src/features/embed/services/embed-chat-client.ts` using `env.NEXT_PUBLIC_API_URL` |
| Express `req.on('close')` fires when request body finishes reading in Node 18+ if attached to `req` instead of `res` | `backend/src/modules/chat/chat.controller.ts` | Prematurely aborting Groq stream right after reading JSON body | Listen to `res.on('close', () => { if (!res.writableEnded) abortController.abort(); })` so abort triggers only on genuine client disconnect before stream end |
| Concurrent first-message race on `(tenantId, visitorId)` unique index | `backend/src/infra/database/schema.ts:116` | Two simultaneous first messages could throw PG `23505` | Use `insert(conversations).values(...).onConflictDoNothing().returning()` followed by `select` when empty |
| Next.js 16 deprecated `middleware.ts` in favor of `proxy.ts` | `frontend/node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md` | Build warning or broken header injection if using legacy convention | Implement `frontend/src/proxy.ts` exporting `proxy(request)` and `config.matcher = ['/embed/:publicKey*']` |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Streaming wire protocol | Native SSE (`text/event-stream`) with `delta`/`done`/`error` JSON payloads | Zero extra frontend AI SDK packages, trivial to parse with `ReadableStream` + unit tests, clean separation from `ApiResponse<T>` |
| Persistence timing | Persist `user` + `assistant` messages together in a DB transaction upon non-empty completion | Prevents orphan unanswered user messages or partial/corrupt assistant rows when Groq fails or client aborts mid-stream |
| CSP header injection | Next.js 16 `src/proxy.ts` calling `GET /chat/widget/:publicKey/config` | Only place in App Router where per-request dynamic `Content-Security-Policy` headers can be set on a rendered page response |
