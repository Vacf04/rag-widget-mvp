# widget-chat verification

**Verdict**: PASS
**Proofs**: `proofs.md` at a2ea5fe
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `vector-search.service.spec.ts` `VectorSearchService > embeds query and returns at most 5 chunks ordered by distance` | yes (closed in ecdca87) |
| C2 | `vector-search.service.spec.ts` `VectorSearchService > filters by tenantId and READY document status` | yes |
| C3 | `vector-search.service.spec.ts` `VectorSearchService > excludes chunks with similarity below 0.35` | yes |
| C4 | `vector-search.service.spec.ts` `VectorSearchService > returns empty array when no chunks match` | yes |
| C5 | `chat.e2e-spec.ts` `Widget Chat (e2e) > streams RAG-grounded answer as SSE delta and done events` | yes |
| C6 | `chat.service.spec.ts` `ChatService > prepares LLM reply with grounded prompt and last 6 history messages` | yes (closed in ecdca87) |
| C7 | `chat.e2e-spec.ts` `Widget Chat (e2e) > streams fixed fallback without calling LLM when no chunks match` | yes |
| C8 | `chat.service.spec.ts` `ChatService > persists user and assistant messages and updates conversation timestamp` | yes |
| C9 | `chat.e2e-spec.ts` `Widget Chat (e2e) > returns chronological visitor history and empty list for new visitor` | yes |
| C10 | `chat.e2e-spec.ts` `Widget Chat (e2e) > returns public widget config without sensitive tenant fields` | yes |
| C11 | `chat.e2e-spec.ts` `Widget Chat (e2e) > returns 404 for unknown publicKey` | yes |
| C12 | `chat.e2e-spec.ts` `Widget Chat (e2e) > returns 403 when Origin header is missing or not allowed` | yes |
| C13 | `chat.e2e-spec.ts` `Widget Chat (e2e) > applies widget rate limit metadata on public endpoints` | yes |
| C14 | `chat.e2e-spec.ts` `Widget Chat (e2e) > emits SSE error without persisting partial assistant message on LLM failure` | yes |
| C15 | `proxy.spec.ts` `proxy > sets CSP frame-ancestors header from tenant allowed origins` | yes |
| C16 | `page.spec.tsx` `EmbedPage > renders unavailable state when tenant config is not found` | yes |
| C17 | `visitor-id.spec.ts` `visitorId utility > falls back to in-memory id when localStorage throws` | yes |
| C18 | `embed-chat.spec.tsx` `EmbedChat > shows loading state and disables composer while fetching history` | yes |
| C19 | `embed-message-list.spec.tsx` `EmbedMessageList > renders welcome bubble when history is empty` | yes |
| C20 | `embed-message-list.spec.tsx` `EmbedMessageList > renders user and assistant messages in chronological order` | yes |
| C21 | `embed-chat.spec.tsx` `EmbedChat > streams assistant tokens live and re-enables composer on done` | yes |
| C22 | `embed-chat.spec.tsx` `EmbedChat > displays unauthorized origin message on 403 and retry banner on stream error` | yes |
| C23 | `embed-chat.spec.tsx` `EmbedChat > keeps header and composer outside the scrollable message list` | yes |
| C24 | `embed-chat-header.spec.tsx` `EmbedChatHeader > posts rag-widget:close message to parent on close click` | yes |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| Changing `.orderBy(asc(distance))` to `desc(distance)` or another column would not fail C1 | `backend/src/modules/rag/vector-search.service.spec.ts:199-245` — `createFakeDb` captures `orderExpr` without inspecting it and hardcodes `results.sort((a, b) => a.distance - b.distance)` | Inspect `orderExpr` in `createFakeDb` (assert cosine distance `<=>` and respect `asc`/`desc` direction) so wrong ordering fails C1 | `ecdca87` (C1) |
| Removing or changing the 6-message history cap (`MAX_LLM_HISTORY_MESSAGES`) or `desc` ordering would not fail C6 | `backend/src/modules/chat/chat.service.spec.ts:31-32,300-355` — `createDbMock` ignores `.limit(n)` and `.orderBy(...)`, and `recentDesc` has exactly 6 rows | Make `createDbMock` slice `result.slice(0, n)` in `.limit(n)` (and assert `desc` order + `limit(6)`), seed >6 messages (e.g. 8) in C6, and assert only the 6 most recent messages are returned chronologically | `ecdca87` (C6) |
