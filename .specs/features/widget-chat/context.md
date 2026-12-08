# Widget Chat Context

**Gathered:** 2026-12-08
**Spec:** `.specs/features/widget-chat/spec.md`
**Status:** Ready for design

---

## Feature Boundary

Deliver end-to-end RAG-powered chat for the embeddable widget:
1. Vector similarity search over tenant-scoped `document_chunks` in `pgvector` (backend `rag` module).
2. LLM integration via Vercel AI SDK (`ai` + `@ai-sdk/groq`) in `backend/src/infra/ai/`.
3. Public widget chat module (`backend/src/modules/chat/`) with `publicKey` resolution, strict `Origin` validation against `allowed_origins`, conversation/message persistence, and token-by-token streaming responses.
4. Isolated widget chat UI at `/embed/[publicKey]` (outside the dashboard layout) with `visitorId` persistence in `localStorage`, history reload, live streaming rendering, dynamic `Content-Security-Policy: frame-ancestors`, and close-message integration with `public/widget.js`.

Explicitly outside this feature: dashboard `/conversations` read-only history screen and `notifications` BullMQ queue / SSE stream.

---

## Implementation Decisions

### 1. Chat Response Delivery
- **User decision:** Streaming token-a-token (`streamText`) — faster perceived response in the widget chat, using a streaming protocol outside the standard `ApiResponse<T>` envelope for the message-send endpoint.
- Pre-stream validation/auth/origin errors (400/403/404/429) still go through `AllExceptionsFilter` and return standard `ApiResponse<null>`.
- Non-streaming endpoints (e.g., loading widget history or public metadata) continue using `ApiResponseUtil.success(...)`.

### 2. No Matching Chunks / No READY Documents Fallback
- **User decision:** Return a fixed fallback message without calling the LLM (saves tokens, zero hallucination, deterministic behavior) and persist both the user message and the fallback assistant message in the conversation history.
- Deliver the fallback through the same streaming endpoint format so the widget frontend handles a single unified response contract.

### 3. Visitor History & LLM Conversation Context
- **User decision:** Reload the visitor's conversation history for their `visitorId` when `/embed/[publicKey]` opens, and include recent conversation messages as context when calling the LLM so follow-up questions work naturally.

### 4. Origin Validation & Frame Security
- **User decision:** Validate the HTTP `Origin` header literally against the tenant's `allowed_origins` on public widget API routes (`403` when missing or not registered) and emit `Content-Security-Policy: frame-ancestors` populated with the tenant's `allowed_origins` on `/embed/[publicKey]`.
- In development or direct testing, the tenant registers the frontend origin (e.g. `http://localhost:3000`) in `allowed_origins`, matching `README.md`.

### Agent's Discretion
- Default Groq model: `llama-3.1-8b-instant`, overridable via optional `GROQ_MODEL` env var in `env.config.ts`.
- Vector retrieval defaults: `topK = 5`, cosine similarity threshold = `0.35` (configurable constants in `rag`).
- LLM conversation context window: last `6` persisted messages (3 turns) passed to `streamText`.
- Input bounds: `message` trimmed length 1–2000 chars, `visitorId` trimmed length 1–128 chars.
- Public widget rate limit: `@Throttle({ default: { ttl: 60_000, limit: 300 } })`.
- Streaming wire format: Server-Sent Events (`text/event-stream`) with typed JSON events (`delta`, `done`, `error`) so browser `fetch` + `ReadableStream` parses chunks reliably without extra client SDK dependencies.

### Declined / Undiscussed Gray Areas → Assumptions
- None — all four gray areas were answered directly by the user.

---

## Specific References

- Visual consistency with the existing static preview in `frontend/src/features/widget/components/widget-preview-card.tsx` (light mode, `--primary` green header with title/subtitle and close button, muted assistant bubbles, primary user bubbles, bottom input bar with send button).
- Embed script contract in `frontend/public/widget.js` (`380px × 540px` iframe pointing to `/embed/<publicKey>`).

---

## Deferred Ideas

- Dashboard `/conversations` read-only history page (next feature after `widget-chat`).
- `notifications` BullMQ queue + worker + SSE bell indicator in the dashboard header (feature after `/conversations`).
- Dashboard `/` overview metrics.
