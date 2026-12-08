# Widget Chat Specification

**Approved**: 2026-12-08 - user: "sim"

## Problem Statement

Tenants can already upload knowledge-base documents (ingested into `pgvector`) and configure their widget snippet and `allowed_origins`, but visitors cannot yet ask questions or receive RAG-grounded answers. The embeddable route `/embed/[publicKey]` referenced by `public/widget.js` does not exist, and there is no vector retrieval, LLM integration, or public chat API. Delivering this feature closes the core RAG loop and creates the persisted conversations and messages needed by downstream dashboard features.

## Goals

- [ ] Retrieve relevant tenant-scoped knowledge chunks from `pgvector` using cosine similarity with strict tenant isolation and a minimum similarity threshold.
- [ ] Stream grounded LLM answers token-by-token via Groq (`@ai-sdk/groq` + Vercel AI SDK) while avoiding hallucination via a deterministic no-context fallback.
- [ ] Enforce widget security (`publicKey` resolution, literal `Origin` validation against `allowed_origins`, `CSP: frame-ancestors`, and dedicated rate limiting).
- [ ] Provide an isolated, responsive chat UI at `/embed/[publicKey]` with `visitorId` persistence, history reload, live streaming, and error recovery.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| Dashboard `/conversations` read-only history page | Separate next feature; this spec only persists conversations/messages and serves visitor history to the widget |
| Notifications queue (`notifications`) and dashboard SSE stream | Separate feature after `/conversations` |
| Human handoff / agent replies | Explicitly out of scope in root `AGENTS.md` |
| Custom widget theming, avatar uploads, or multi-language selector | Out of scope for MVP; widget uses the fixed light-mode `--primary` design system |
| Conversation retention / TTL archival jobs | Out of scope for MVP; conversations cascade-delete when a tenant is deleted |

---

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Chat response delivery format | Token-by-token streaming (`streamText` over `text/event-stream` SSE events `delta` / `done` / `error`) for message sending; JSON `ApiResponse<T>` for history/metadata and pre-stream errors | User chose streaming token-a-token for faster perceived UX; SSE over `fetch` works natively with custom headers and zero extra frontend SDKs | y |
| Behavior when no chunks meet similarity threshold or no `READY` documents exist | Return fixed Portuguese fallback message without calling Groq, streamed via the same SSE contract and persisted in `messages` | User chose deterministic fallback without LLM call to save tokens and eliminate hallucination | y |
| Visitor history and LLM conversation context | Reload prior messages for `visitorId` when `/embed/[publicKey]` opens and pass up to the last 6 messages to the LLM | User chose persistent history reload + recent context for follow-up questions | y |
| Origin validation between `/embed/[publicKey]` and API | Literal `Origin` header check against tenant `allowed_origins` (`403` when missing or unlisted) + `Content-Security-Policy: frame-ancestors` with tenant `allowed_origins` on `/embed/[publicKey]` | User chose strict literal validation matching `backend/AGENTS.md` and `README.md` | y |
| Default Groq model | `llama-3.1-8b-instant`, overridable via optional `GROQ_MODEL` env var | Fast, low-latency model suited for streaming widget chat; env override avoids code changes | y |
| Vector search parameters | `topK = 5`, minimum cosine similarity = `0.35` (`1 - cosineDistance >= 0.35`), querying only chunks whose parent document has status `READY` | Balanced precision/recall for `paraphrase-multilingual-MiniLM-L12-v2` (384 dims) without leaking `PENDING`/`FAILED` docs | y |
| Input validation bounds | `message` trimmed 1–2000 chars; `visitorId` trimmed 1–128 chars; `publicKey` trimmed 1–128 chars | Enforces `@MaxLength` rule from `backend/AGENTS.md` and prevents payload abuse | y |
| Public widget rate limit | 300 requests per 60 seconds per IP via `@Throttle` on public widget chat routes | Higher than default global 60/min per `backend/AGENTS.md` rule 3 | y |
| Data lifecycle / expiry dimension | N/A because MVP has no TTL/archival requirement; rows delete via `ON DELETE CASCADE` on tenant deletion | Bounded to MVP scope in root `AGENTS.md` | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Tenant-Scoped Vector Retrieval (RAG Search) ⭐ MVP

**User Story**: As a tenant, I want visitor questions to search only my own `READY` knowledge-base chunks so that answers are accurate and never leak another tenant's data.

**Why P1**: Vector retrieval is the foundation of RAG; without tenant-isolated similarity search, the chat cannot ground responses.

**Acceptance Criteria**:

1. WHEN a search query is executed for a `tenantId` THEN the system SHALL generate a 384-dimension query embedding using `EmbeddingProvider` and query `document_chunks` ordered by ascending cosine distance (`<=>`), returning at most 5 chunks.
2. The system SHALL filter every vector search query by `document_chunks.tenantId = tenantId` and `documents.status = 'READY'`.
3. The system SHALL exclude any chunk whose cosine similarity (`1 - cosineDistance`) is strictly less than `0.35`.
4. IF the tenant has no `READY` documents or no chunks meet the `0.35` similarity threshold THEN the system SHALL return an empty chunk list without throwing an error.

**Independent Test**: Seed chunks for Tenant A (`READY` and `PENDING`) and Tenant B (`READY`), run vector search for Tenant A, and verify only Tenant A's `READY` chunks with similarity >= `0.35` are returned in descending similarity order.

---

### P1: Public Widget Chat API with Groq Streaming & Persistence ⭐ MVP

**User Story**: As a visitor on a client website, I want to send questions through the widget and receive streamed answers grounded in the company's documents while keeping my conversation history.

**Why P1**: Core end-to-end backend capability that connects vector search, Groq LLM streaming, Origin security, and conversation persistence.

**Acceptance Criteria**:

1. WHEN a client sends `POST /chat/widget/:publicKey/messages` with a valid `Origin` header, `visitorId` (1–128 chars), and `message` (1–2000 chars) THEN the system SHALL resolve the tenant by `publicKey`, find or create the conversation for `(tenantId, visitorId)`, run RAG vector search, and respond with `200 OK` and `Content-Type: text/event-stream`.
2. WHEN vector search returns one or more relevant chunks THEN the system SHALL call Groq via Vercel AI SDK (`streamText` with `@ai-sdk/groq`) passing a system prompt instructing the model to answer exclusively from the provided chunks, up to the last 6 persisted messages of that conversation as history, and the new user message, emitting `delta` SSE events for each text chunk followed by a `done` SSE event containing `{ conversationId, messageId, content }`.
3. WHEN vector search returns zero chunks THEN the system SHALL skip calling Groq, stream the fixed fallback message `"Desculpe, não encontrei informações suficientes na base de conhecimento para responder a essa pergunta."` as a `delta` event followed by `done`, and persist both the `user` and `assistant` messages.
4. WHEN a streamed response completes with non-empty text THEN the system SHALL persist both the `user` message and the complete `assistant` message in `messages` linked to `(conversationId, tenantId)` and update `conversations.updatedAt`.
5. WHEN a client sends `GET /chat/widget/:publicKey/messages?visitorId=<id>` with a valid `Origin` header THEN the system SHALL return `200 OK` with `ApiResponse<{ conversationId: string | null; tenantName: string; messages: WidgetMessage[] }>` ordered chronologically (`createdAt ASC, id ASC`), returning an empty `messages` array when no conversation exists for that `visitorId`.
6. WHEN a client sends `GET /chat/widget/:publicKey/config` (server-side metadata lookup for `/embed/[publicKey]` CSP headers) THEN the system SHALL return `200 OK` with `ApiResponse<{ tenantName: string; allowedOrigins: string[] }>` without exposing `tenantId`, `email`, or `passwordHash`.
7. IF `publicKey` does not match any tenant on any public widget endpoint THEN the system SHALL return `404 Not Found` formatted by `AllExceptionsFilter`.
8. IF the `Origin` header is missing or not listed in the tenant's `allowed_origins` on `POST /chat/widget/:publicKey/messages` or `GET /chat/widget/:publicKey/messages` THEN the system SHALL return `403 Forbidden` formatted by `AllExceptionsFilter` and log the rejection.
9. The system SHALL apply `@Throttle({ default: { ttl: 60_000, limit: 300 } })` on public widget chat endpoints.

**Independent Test**: With a mocked Groq stream provider and real PostgreSQL + `pgvector`, call `POST /chat/widget/:publicKey/messages` and `GET /chat/widget/:publicKey/messages` to verify Origin enforcement, chunk-grounded streaming, zero-chunk fallback, and persisted history.

---

### P1: Isolated Widget Chat UI (`/embed/[publicKey]`) ⭐ MVP

**User Story**: As a visitor on a client website, I want a clean, fast chat window inside the widget iframe where I can read previous messages, send new questions, and see answers stream in real time.

**Why P1**: Delivers the actual user-facing widget interface referenced by `public/widget.js`.

**Acceptance Criteria**:

1. WHEN a browser requests `/embed/[publicKey]` for an existing tenant THEN the Next.js app SHALL render the isolated chat page without the dashboard sidebar/header and set the HTTP response header `Content-Security-Policy` with `frame-ancestors` set to the tenant's `allowed_origins` (or `'none'` when the tenant has zero registered origins).
2. WHEN `/embed/[publicKey]` loads in the browser THEN the system SHALL read or generate a persistent `visitorId` in `localStorage` scoped to `publicKey` (`rag_widget_visitor_<publicKey>`) and fetch prior messages from `GET /chat/widget/:publicKey/messages?visitorId=<id>`.
3. WHILE the initial history request is in flight THEN the widget UI SHALL display a loading state in the message area and disable message submission.
4. WHEN history loads with zero messages THEN the widget UI SHALL display an empty-state welcome bubble (`"Olá! Como posso ajudar você hoje?"`) and enable the message input.
5. WHEN history loads with existing messages THEN the widget UI SHALL render all messages in chronological order (visitor messages styled with `bg-primary text-primary-foreground`, assistant messages styled with `bg-muted text-foreground`) and scroll to the bottom.
6. WHEN a visitor types a non-empty message and clicks the send button or presses `Enter` THEN the widget UI SHALL immediately append the visitor message, clear the input, enter the streaming state (disabling input and send button and showing a `"Digitando..."` indicator until the first token arrives), and incrementally render incoming `delta` tokens into the assistant bubble.
7. WHEN the `done` SSE event arrives THEN the widget UI SHALL finalize the assistant message and re-enable the input and send button.
8. WHILE the message list overflows vertically THEN the widget UI SHALL keep the header and composer fixed in view and scroll only the message list vertically, working cleanly at `380px × 540px` and down to `320px` width without horizontal overflow.
9. WHEN the visitor clicks the close button (`X`) in the chat header THEN the widget UI SHALL send `window.parent.postMessage({ type: 'rag-widget:close' }, '*')`, and `public/widget.js` SHALL hide the iframe upon receiving that message from the iframe's origin.

**Independent Test**: Open `/embed/<publicKey>` (both standalone with its origin registered and via `widget.js`), send a message, observe live token streaming, reload the page, and verify the previous conversation is restored from `localStorage` + API.

---

## Edge Cases

- IF `message` is empty, whitespace-only, or exceeds 2000 characters THEN the API SHALL return `400 Bad Request` and the widget UI SHALL prevent submission of empty/whitespace messages.
- IF `visitorId` is missing, empty, or exceeds 128 characters THEN the API SHALL return `400 Bad Request`.
- IF two concurrent first-message requests arrive simultaneously for the same `(tenantId, visitorId)` THEN the system SHALL resolve both to the same `conversations` row via conflict-safe upsert without throwing a `500` unique-constraint error.
- IF Groq throws an error or times out before or during streaming THEN the system SHALL NOT persist an empty or partial assistant message, SHALL log the error without exposing `GROQ_API_KEY`, and SHALL emit an SSE `error` event (or `502 Bad Gateway` if before headers are flushed) so the widget UI displays a recoverable error banner with a retry option.
- IF `/embed/[publicKey]` is opened for an unknown `publicKey` THEN the system SHALL render a clear unavailable state (`"Assistente indisponível."`) without crashing or exposing internal error details.
- IF the browser's `Origin` is rejected with `403` when loading history or sending a message THEN the widget UI SHALL display an unauthorized-origin error state (`"Este site não está autorizado a usar este chat."`) and disable message submission.
- IF `localStorage` is blocked by browser privacy settings inside a third-party iframe THEN the widget UI SHALL fall back to an in-memory generated `visitorId` for the current session without crashing.
- IF the request to `POST /chat/widget/:publicKey/messages` is aborted by the client mid-stream THEN the backend SHALL abort the upstream Groq stream cleanly and SHALL NOT persist a partial assistant message.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| RAG-01 | P1: Tenant-Scoped Vector Retrieval (RAG Search) | Execute | Implemented |
| RAG-02 | P1: Tenant-Scoped Vector Retrieval (RAG Search) | Execute | Implemented |
| RAG-03 | P1: Tenant-Scoped Vector Retrieval (RAG Search) | Execute | Implemented |
| RAG-04 | P1: Tenant-Scoped Vector Retrieval (RAG Search) | Execute | Implemented |
| CHAT-01 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| CHAT-02 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| CHAT-03 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| CHAT-04 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| CHAT-05 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| CHAT-06 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| CHAT-07 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| CHAT-08 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| CHAT-09 | P1: Public Widget Chat API with Groq Streaming & Persistence | Execute | Implemented |
| EMBED-01 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |
| EMBED-02 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |
| EMBED-03 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |
| EMBED-04 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |
| EMBED-05 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |
| EMBED-06 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |
| EMBED-07 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |
| EMBED-08 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |
| EMBED-09 | P1: Isolated Widget Chat UI (`/embed/[publicKey]`) | Execute | Implemented |

**Coverage:** 22 total, 22 mapped to tasks, 0 unmapped

---

## Sources

- `AGENTS.md`, `backend/AGENTS.md`, `frontend/AGENTS.md` - architecture, multitenancy, Origin/CSP security, throttling, `ApiResponse<T>`, and Next.js App Router conventions
- `.specs/features/widget-chat/context.md` - user decisions on streaming delivery, zero-chunk fallback, visitor history + LLM context, and literal Origin validation
- `frontend/src/features/widget/components/widget-preview-card.tsx` - visual reference for the light-mode `--primary` widget header, bubbles, and composer
- `frontend/public/widget.js` - embeddable script contract (`380px × 540px` iframe at `/embed/<publicKey>`)

---

## Success Criteria

- [ ] A visitor on an authorized origin can ask a question in `/embed/[publicKey]` and see a RAG-grounded answer stream token-by-token from Groq based exclusively on that tenant's `READY` documents.
- [ ] Questions with no matching chunks return the fixed fallback message without invoking Groq, and still persist to the conversation history.
- [ ] Requests from unauthorized origins receive `403` on the API and are blocked from framing via `Content-Security-Policy: frame-ancestors`.
- [ ] Reloading `/embed/[publicKey]` restores the visitor's prior messages and follow-up questions use recent conversation context.
- [ ] All backend unit/E2E tests and frontend unit/component tests pass with zero lint or build errors.
