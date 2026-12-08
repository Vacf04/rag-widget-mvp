# widget-chat proofs

**HEAD**: 15c6268
**Tree**: clean
**Shell**: /bin/sh
**Result**: 26 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run backend-unit / ✓ VectorSearchService > embeds query and returns at most 5 chunks ordered by distance` | pass |
| C2 | `run backend-unit / ✓ VectorSearchService > filters by tenantId and READY document status` | pass |
| C3 | `run backend-unit / ✓ VectorSearchService > excludes chunks with similarity below 0.35` | pass |
| C4 | `run backend-unit / ✓ VectorSearchService > returns empty array when no chunks match` | pass |
| C5 | `run backend-e2e / ✓ Widget Chat (e2e) > streams RAG-grounded answer as SSE delta and done events` | pass |
| C6 | `run backend-unit / ✓ ChatService > prepares LLM reply with grounded prompt and last 6 history messages` | pass |
| C7 | `run backend-e2e / ✓ Widget Chat (e2e) > streams fixed fallback without calling LLM when no chunks match` | pass |
| C8 | `run backend-unit / ✓ ChatService > persists user and assistant messages and updates conversation timestamp` | pass |
| C9 | `run backend-e2e / ✓ Widget Chat (e2e) > returns chronological visitor history and empty list for new visitor` | pass |
| C10 | `run backend-e2e / ✓ Widget Chat (e2e) > returns public widget config without sensitive tenant fields` | pass |
| C11 | `run backend-e2e / ✓ Widget Chat (e2e) > returns 404 for unknown publicKey` | pass |
| C12 | `run backend-e2e / ✓ Widget Chat (e2e) > returns 403 when Origin header is missing or not allowed` | pass |
| C13 | `run backend-e2e / ✓ Widget Chat (e2e) > applies widget rate limit metadata on public endpoints` | pass |
| C14 | `run backend-e2e / ✓ Widget Chat (e2e) > emits SSE error without persisting partial assistant message on LLM fa` | pass |
| C15 | `run frontend-unit / ✓ proxy > sets CSP frame-ancestors header from tenant allowed origins` | pass |
| C16 | `run frontend-unit / ✓ EmbedPage > renders unavailable state when tenant config is not found` | pass |
| C17 | `run frontend-unit / ✓ visitorId utility > falls back to in-memory id when localStorage throws` | pass |
| C18 | `run frontend-unit / ✓ EmbedChat > shows loading state and disables composer while fetching history` | pass |
| C19 | `run frontend-unit / ✓ EmbedMessageList > renders welcome bubble when history is empty` | pass |
| C20 | `run frontend-unit / ✓ EmbedMessageList > renders user and assistant messages in chronological order` | pass |
| C21 | `run frontend-unit / ✓ EmbedChat > streams assistant tokens live and re-enables composer on done` | pass |
| C22 | `run frontend-unit / ✓ EmbedChat > displays unauthorized origin message on 403 and retry banner on stream error` | pass |
| C23 | `run frontend-unit / ✓ EmbedChat > keeps header and composer outside the scrollable message list` | pass |
| C24 | `run frontend-unit / ✓ EmbedChatHeader > posts rag-widget:close message to parent on close click` | pass |
| Build | `cd backend && npm run build && npm run lint` | pass |
| Build | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run bui` | pass |

## Output

`Run backend-unit` - exit 0

```
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > returns public widget config with only tenantName and allowedOrigins 4ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > throws NotFoundException when publicKey does not exist 1ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > throws ForbiddenException and logs warning when Origin header is missing 1ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > throws ForbiddenException and logs warning when Origin is not in allowed_origins 1ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > returns empty message list when visitor has no conversation yet 1ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > returns chronological visitor messages when conversation exists 2ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > returns fallback mode when vector search finds zero chunks 1ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > resolves existing conversation via select when upsert hits unique conflict 1ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > prepares LLM reply with grounded prompt and last 6 history messages 2ms
 ✓ src/modules/chat/chat.service.spec.ts > ChatService > persists user and assistant messages and updates conversation timestamp 1ms

 Test Files  7 passed (7)
      Tests  37 passed (37)
   Start at  17:34:24
   Duration  993ms (import 88%, transform 7%, tests 3%, worker 2%)
```

`Run backend-e2e` - exit 0

```
 ✓ test/chat.e2e-spec.ts > Widget Chat (e2e) > streams fixed fallback without calling LLM when no chunks match 18ms
 ✓ test/chat.e2e-spec.ts > Widget Chat (e2e) > returns chronological visitor history and empty list for new visitor 19ms
 ✓ test/chat.e2e-spec.ts > Widget Chat (e2e) > returns public widget config without sensitive tenant fields 17ms
 ✓ test/chat.e2e-spec.ts > Widget Chat (e2e) > returns 404 for unknown publicKey 16ms
 ✓ test/chat.e2e-spec.ts > Widget Chat (e2e) > returns 403 when Origin header is missing or not allowed 11ms
 ✓ test/chat.e2e-spec.ts > Widget Chat (e2e) > applies widget rate limit metadata on public endpoints 8ms
 ✓ test/chat.e2e-spec.ts > Widget Chat (e2e) > emits SSE error without persisting partial assistant message on LLM failure 10ms
 ✓ test/chat.e2e-spec.ts > Widget Chat (e2e) > returns 400 for blank or oversized message and visitorId 18ms

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  17:34:25
   Duration  1.41s (import 76%, tests 18%, transform 5%)

[Nest] 325430  - 08/12/2026, 17:34:27   ERROR [ChatController] LLM streaming failed for tenant=3c42ce09-17cf-4a4b-8081-9418cef301f2 conversation=873e3ddf-668f-46ab-9763-c43000e038b6: Groq upstream 503
```

`Run frontend-unit` - exit 0

```
 ✓ src/features/embed/components/embed-chat.spec.tsx > EmbedChat > shows loading state and disables composer while fetching history 237ms
 ✓ src/features/embed/components/embed-chat.spec.tsx > EmbedChat > loads and renders persisted history messages for the visitor 17ms
 ✓ src/features/embed/components/embed-chat.spec.tsx > EmbedChat > streams assistant tokens live and re-enables composer on done 45ms
 ✓ src/features/embed/components/embed-chat.spec.tsx > EmbedChat > displays unauthorized origin message on 403 and retry banner on stream error 52ms
 ✓ src/features/embed/components/embed-chat.spec.tsx > EmbedChat > retries failed message without duplicating user bubble 37ms
 ✓ src/features/embed/components/embed-chat.spec.tsx > EmbedChat > keeps header and composer outside the scrollable message list 12ms

 Test Files  11 passed (11)
      Tests  45 passed (45)
   Start at  17:34:27
   Duration  2.75s (environment 74%, setup 12%, import 7%, tests 5%, transform 2%, worker 1%)

(!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to become the default in a future major version of Vite:
  - ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1). Use a `.mjs` extension or set `"type": "module"` in the closest package.json
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.
```
