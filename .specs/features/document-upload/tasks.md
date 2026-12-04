# Document Upload Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/document-upload/design.md`
**Status**: Approved
**Approved**: 2026-12-04 - user: "sim"
**Build**: `cd backend && npm run build && npm run lint; cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint`
**Run backend-unit**: `cd backend && npx vitest run src/modules/documents src/modules/rag --reporter=verbose`
**Run backend-e2e**: `cd backend && npx vitest run --config ./vitest.config.e2e.ts test/documents.e2e-spec.ts --reporter=verbose`
**Run frontend-unit**: `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npx vitest run src/features/documents "src/app/(dashboard)/documents" --reporter=verbose`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `backend/AGENTS.md` (rule 10), `frontend/AGENTS.md` (rule 16), `backend/vitest.config.ts`, `backend/vitest.config.e2e.ts`, `frontend/vitest.config.ts`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Backend constants / interfaces / module wiring | none | Build & lint gate only | `backend/src/infra/queues/*.ts`, `backend/src/modules/*/interfaces/*.ts`, `*.module.ts` | `cd backend && npm run build && npm run lint` |
| Backend validator / providers / services / processor / interceptor | unit | All branches; 1:1 to spec ACs; tenant filter asserted | `backend/src/modules/{documents,rag}/**/*.spec.ts` | `cd backend && npm test` |
| Backend HTTP E2E | e2e | Every `/documents` route: happy + validation + 401 + 404 cross-tenant + 409 + 400 non-UUID | `backend/test/documents.e2e-spec.ts` | `cd backend && npm run test:e2e` |
| Frontend types / config / shadcn primitives / static loading | none | Build & lint gate only | `frontend/src/features/documents/types/`, `frontend/src/components/ui/*.tsx`, `next.config.ts` | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint` |
| Frontend utils / schemas / services / actions / client components / page | unit | Every rule and message; dialog confirm/cancel; polling on/off with fake timers; page error state | `frontend/src/features/documents/**/*.spec.{ts,tsx}`, `frontend/src/app/(dashboard)/documents/*.spec.tsx` | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |
| Learning document | none | Check C44 command | `docs/document-upload-flow.md` | see C44 |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick (Backend) | Backend unit-tested tasks | `cd backend && npm test` |
| Full (Backend) | Backend e2e tasks | `cd backend && npm test && npm run test:e2e` |
| Quick (Frontend) | Frontend unit-tested tasks | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |
| Build | Config/interface/primitive/wiring tasks and phase ends | `cd backend && npm run build && npm run lint && npm test && npm run test:e2e && cd ../frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run build && npm run lint && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm test` |

---

## Execution Plan

Phases run in order; tasks within a phase run in order.

### Phase 1: Backend documents API

```
T1 → T2 → T3 → T4 → T5 → T6 → T7
```

### Phase 2: Backend ingestion worker

```
T8 → T9 → T10 → T11 → T12 → T13
```

### Phase 3: Frontend data layer

```
T14 → T15 → T16 → T17 → T18 → T19 → T20 → T21
```

### Phase 4: Frontend UI

```
T22 → T23 → T24 → T25 → T26 → T27 → T28
```

### Phase 5: Learning document

```
T29
```

---

## Task Breakdown

### T1: Add ingestion job name and retry policy

**What**: Add `RAG_INGESTION_JOB_NAME = 'ingest-document'` and `RAG_INGESTION_JOB_OPTIONS` (`attempts: 3`, exponential backoff `5000`, `removeOnComplete: true`, `removeOnFail: 100`).
**Where**: `backend/src/infra/queues/queues.constants.ts`
**Depends on**: None
**Reuses**: existing `RAG_INGESTION_QUEUE`
**Requirement**: DOC-05

**Done when**:

- [x] Constants exported with the values above
- [x] Gate passes: build + lint

**Tests**: none
**Gate**: build
**Commit**: `feat(queues): add rag-ingestion job name and retry policy`

---

### T2: Create document and ingestion-job interfaces

**What**: Create `DocumentStatus`, `DocumentView`, `UploadedDocumentFile` and `IngestionJobData` contracts.
**Where**: `backend/src/modules/documents/interfaces/document.interface.ts`, `backend/src/modules/rag/interfaces/ingestion-job.interface.ts`
**Depends on**: T1
**Reuses**: `backend/src/modules/auth/interfaces/auth.interface.ts` style
**Requirement**: DOC-01, DOC-04

**Done when**:

- [x] `DocumentView` has exactly `id`, `filename`, `status`, `errorMessage`, `createdAt`
- [x] `IngestionJobData` is `{ documentId: string; tenantId: string }`
- [x] Gate passes: build + lint

**Tests**: none
**Gate**: build
**Commit**: `feat(documents): add document and ingestion job contracts`

---

### T3: Implement document file validator

**What**: Pure `validateDocumentFiles(files)` and `getDocumentExtension(name)` enforcing count 1-5, `.pdf`/`.txt`/`.md` (case-insensitive), `%PDF-` header, ≤ 10 MB, with the spec messages.
**Where**: `backend/src/modules/documents/providers/document-file.validator.ts`
**Depends on**: T2
**Reuses**: `@nestjs/common` exceptions
**Requirement**: DOC-02

**Done when**:

- [x] Throws 400 "Envie ao menos um arquivo." for 0 files
- [x] Throws 400 "Envie no máximo 5 arquivos por vez." for 6 files
- [x] Throws 400 "Tipo de arquivo não suportado. Envie PDF, TXT ou MD." for `.docx` and for a `.pdf` without `%PDF-`
- [x] Throws 413 "Arquivo maior que 10 MB." for 10 MB + 1 byte; accepts exactly 10 MB
- [x] Accepts `.PDF`/`.Md` uppercase extensions
- [x] Unit tests pass (≥ 7)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): validate uploaded file count, type and size`

---

### T4: Implement DocumentStorageProvider

**What**: `save`, `read` and `remove` rooted at `UPLOAD_DIR/<tenantId>/`, file named `<documentId><ext>`, `remove` ignoring `ENOENT`.
**Where**: `backend/src/modules/documents/providers/document-storage.provider.ts`
**Depends on**: T3
**Reuses**: `ConfigService<EnvConfig>`; tmp-dir test pattern from `auth.service.spec.ts`
**Requirement**: DOC-01, DOC-08

**Done when**:

- [x] `save` writes `UPLOAD_DIR/<tenantId>/<documentId><ext>` and returns that path
- [x] `save` never uses the original file name in the path
- [x] `remove` deletes the file and resolves when it is already missing
- [x] Unit tests (real tmp dir) pass (≥ 4)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add local disk storage provider for tenant files`

---

### T5: Implement DocumentsService

**What**: `upload`, `list`, `remove`, `reprocess` per design, every query filtered by `tenantId`, jobs enqueued with `RAG_INGESTION_JOB_NAME`, `{ documentId, tenantId }` and `RAG_INGESTION_JOB_OPTIONS`.
**Where**: `backend/src/modules/documents/documents.service.ts`
**Depends on**: T4
**Reuses**: `createDbMock` pattern from `auth.service.spec.ts`
**Requirement**: DOC-01, DOC-06, DOC-08, DOC-09

**Done when**:

- [x] `upload` validates first, saves files, inserts `PENDING` rows, enqueues one job each, returns `DocumentView[]` without `filePath`/`tenantId`
- [x] `upload` saves and enqueues nothing when validation fails; removes saved files when the insert fails
- [x] `list` filters by tenant, orders `createdAt` desc
- [x] `remove` → 404 "Documento não encontrado." when no row; removes the file; still succeeds when the file is missing
- [x] `reprocess` → 404 when not found, 409 "Somente documentos com falha podem ser reprocessados." when not `FAILED` (no enqueue), else `PENDING` + `errorMessage` null + enqueue
- [x] Unit tests pass (≥ 12)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): implement upload, list, delete and reprocess service`

---

### T6: Implement DocumentUploadInterceptor

**What**: Wrap `FilesInterceptor('files', 5, { storage: memoryStorage(), limits: { fileSize: 10 MB } })` and map multer errors to the spec messages.
**Where**: `backend/src/modules/documents/interceptors/document-upload.interceptor.ts`
**Depends on**: T5
**Reuses**: `@nestjs/platform-express` `FilesInterceptor`
**Requirement**: DOC-02

**Done when**:

- [x] `PayloadTooLargeException` from multer becomes 413 "Arquivo maior que 10 MB."
- [x] Too many files (`Unexpected field` / file count) becomes 400 "Envie no máximo 5 arquivos por vez."
- [x] Other errors pass through unchanged
- [x] Unit tests pass (≥ 3)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): map multer upload limits to spec error messages`

---

### T7: Implement DocumentsController, DocumentsModule and wire into AppModule with e2e

**What**: Four routes per design; module registers the queue and exports `DocumentStorageProvider`; `AppModule` imports it; e2e suite with fake DB and fake queue.
**Where**: `backend/src/modules/documents/documents.controller.ts`, `backend/src/modules/documents/documents.module.ts`, `backend/src/app.module.ts`, `backend/test/documents.e2e-spec.ts`
**Depends on**: T6
**Reuses**: `backend/test/auth.e2e-spec.ts` bootstrap; `getQueueToken`
**Requirement**: DOC-01, DOC-02, DOC-06, DOC-08, DOC-09

**Done when**:

- [x] `POST /documents` 201 with created docs; files on disk; one job per doc
- [x] `POST /documents` 400/413 cases from AC 2-5 save nothing; 401 without JWT
- [x] A `tenantId` form field is ignored; documents belong to the JWT tenant
- [x] `GET /documents` returns only the caller's documents, newest first, without `filePath`/`tenantId`
- [x] `DELETE` and `reprocess` cover 200, 404 (other tenant), 409, 400 (non-UUID)
- [x] E2E tests pass (≥ 12)
- [x] Gate passes: `cd backend && npm test && npm run test:e2e`

**Tests**: e2e
**Gate**: full
**Commit**: `feat(documents): expose document routes and register DocumentsModule`

---

### T8: Implement chunkText

**What**: Pure `chunkText(text, size = 1000, overlap = 200)` per design.
**Where**: `backend/src/modules/rag/providers/text-chunker.ts`
**Depends on**: None
**Reuses**: None
**Requirement**: DOC-04

**Done when**:

- [x] Every chunk ≤ 1000 chars; consecutive chunks share 200 chars
- [x] Whitespace-only input returns `[]`; empty chunks dropped
- [x] `\r\n` normalized
- [x] Unit tests pass (≥ 5)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(rag): add overlapping text chunker`

---

### T9: Implement TextExtractorProvider

**What**: Install `unpdf`; `extract(buffer, filename)` returns UTF-8 text for `.txt`/`.md` and `unpdf` text for `.pdf`.
**Where**: `backend/src/modules/rag/providers/text-extractor.provider.ts`
**Depends on**: T8
**Reuses**: `getDocumentExtension` from T3
**Requirement**: DOC-04

**Done when**:

- [x] `unpdf` added to `backend/package.json` dependencies
- [x] `.txt` and `.md` return the exact UTF-8 text (accents preserved)
- [x] A small PDF fixture built in the test returns its text
- [x] Unit tests pass (≥ 3)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(rag): extract text from txt, md and pdf files`

---

### T10: Implement EmbeddingProvider

**What**: Lazy singleton `feature-extraction` pipeline `Xenova/paraphrase-multilingual-MiniLM-L12-v2`, `embed(texts)` with mean pooling + normalize, batches of 16.
**Where**: `backend/src/modules/rag/providers/embedding.provider.ts`
**Depends on**: T9
**Reuses**: `@huggingface/transformers`
**Requirement**: DOC-04

**Done when**:

- [x] `pipeline` is created once across many `embed` calls (mocked in test)
- [x] Returns one 384-number array per input, in order, across batches
- [x] Unit tests pass (≥ 3)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(rag): add singleton local embedding provider`

---

### T11: Implement IngestionService

**What**: `ingest(data)` and `markFailed(data, message)` per design, all queries filtered by `documentId` and `tenantId`.
**Where**: `backend/src/modules/rag/ingestion.service.ts`
**Depends on**: T10
**Reuses**: `DocumentStorageProvider` (T4); `createDbMock` pattern
**Requirement**: DOC-04, DOC-05

**Done when**:

- [x] Sets `PROCESSING` before extraction
- [x] Inside one transaction deletes old chunks, inserts numbered chunks with `tenantId`/`documentId`/384-length embedding, sets `READY` + `errorMessage` null
- [x] Second run leaves only the new chunks
- [x] No text → throws `UnrecoverableError('Nenhum texto encontrado no arquivo.')` and inserts nothing
- [x] Missing document for the tenant → returns without writing
- [x] `markFailed` sets `FAILED` + message filtered by id and tenant
- [x] Unit tests pass (≥ 8)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(rag): implement document ingestion service`

---

### T12: Implement RagIngestionProcessor

**What**: `@Processor(RAG_INGESTION_QUEUE, { concurrency: 1 })` calling `ingest`, deciding `FAILED` on unrecoverable or last attempt, always rethrowing.
**Where**: `backend/src/modules/rag/rag-ingestion.processor.ts`
**Depends on**: T11
**Reuses**: `@nestjs/bullmq` `WorkerHost`
**Requirement**: DOC-05

**Done when**:

- [x] Success → no `markFailed`
- [x] Error on attempt 1 or 2 of 3 → no `markFailed`, error rethrown
- [x] Error on attempt 3 of 3 → `markFailed('Falha ao processar o arquivo.')`, rethrown
- [x] `UnrecoverableError` → `markFailed` with its message, rethrown
- [x] Unit tests pass (≥ 4)
- [x] Gate passes: `cd backend && npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(rag): add rag-ingestion BullMQ processor`

---

### T13: Create RagModule and wire into AppModule

**What**: `RagModule` registers the queue, imports `DocumentsModule`, provides processor/service/extractor/embedding; `AppModule` imports it.
**Where**: `backend/src/modules/rag/rag.module.ts`, `backend/src/app.module.ts`
**Depends on**: T12
**Reuses**: `DocumentsModule` (T7)
**Requirement**: DOC-04

**Done when**:

- [x] App builds and boots its module graph (existing e2e suites still pass)
- [x] Gate passes: build + lint + unit + e2e

**Tests**: none
**Gate**: build
**Commit**: `feat(rag): register RagModule with the ingestion worker`

---

### T14: Create documents types

**What**: `DocumentStatus` and `KnowledgeDocument` types.
**Where**: `frontend/src/features/documents/types/index.ts`
**Depends on**: None
**Reuses**: `frontend/src/features/auth/types/index.ts`
**Requirement**: DOC-07

**Done when**:

- [x] Types match the backend `DocumentView` (dates as ISO strings)
- [x] Gate passes: frontend build + lint

**Tests**: none
**Gate**: build
**Commit**: `feat(documents): add frontend document types`

---

### T15: Raise Server Action body size limit

**What**: Set `experimental.serverActions.bodySizeLimit: '55mb'`.
**Where**: `frontend/next.config.ts`
**Depends on**: T14
**Reuses**: Next docs `serverActions.md`
**Requirement**: DOC-03

**Done when**:

- [x] Config set; `next build` passes
- [x] Gate passes: frontend build + lint

**Tests**: none
**Gate**: build
**Commit**: `chore(frontend): raise server action body limit for document uploads`

---

### T16: Implement document status utils

**What**: `DOCUMENT_STATUS_LABELS`, `hasPendingDocuments`, `formatDocumentDate` (`dd/MM/yyyy HH:mm`).
**Where**: `frontend/src/features/documents/utils/document-status.ts`
**Depends on**: T15
**Reuses**: None
**Requirement**: DOC-07

**Done when**:

- [x] Labels "Pendente", "Processando", "Pronto", "Falhou"
- [x] `hasPendingDocuments` true for any `PENDING`/`PROCESSING`, false otherwise and for `[]`
- [x] Date formatted `dd/MM/yyyy HH:mm` with zero padding
- [x] Unit tests pass (≥ 5)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add status labels, polling rule and date formatting`

---

### T17: Implement document files schema

**What**: Zod schema over `File[]`: 1-5 files, `.pdf`/`.txt`/`.md`, ≤ 10 MB, messages equal to the backend's.
**Where**: `frontend/src/features/documents/schemas/document-files-schema.ts`
**Depends on**: T16
**Reuses**: `frontend/src/features/auth/schemas/auth-schemas.ts` style
**Requirement**: DOC-03

**Done when**:

- [x] Each of the four rules fails with its exact message; valid sets pass
- [x] Unit tests pass (≥ 5)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): validate selected files on the client`

---

### T18: Implement getDocuments service

**What**: `getDocuments()` calls `GET /documents` via `apiClient`.
**Where**: `frontend/src/features/documents/services/get-documents.ts`
**Depends on**: T17
**Reuses**: `get-current-tenant.ts`
**Requirement**: DOC-07

**Done when**:

- [x] Returns the `ApiResponse` from `apiClient('/documents')`
- [x] Unit tests pass (≥ 2)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add documents list service`

---

### T19: Implement uploadDocumentsAction

**What**: Validates `FormData` files with the schema, forwards them to `POST /documents`, `revalidatePath('/documents')`, returns `ActionResponse<KnowledgeDocument[]>`.
**Where**: `frontend/src/features/documents/actions/upload-documents-action.ts`
**Depends on**: T18
**Reuses**: `update-account-action.ts`
**Requirement**: DOC-03

**Done when**:

- [x] Invalid files → error with schema message, no API call
- [x] Success → `apiClient('/documents', { method: 'POST', body: FormData })`, revalidates, message "Documentos enviados para processamento."
- [x] Backend failure → returns its message
- [x] Missing token → "Sessão expirada. Faça login novamente."
- [x] Unit tests pass (≥ 4)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add upload documents server action`

---

### T20: Implement deleteDocumentAction

**What**: `DELETE /documents/:id`, revalidate, `ActionResponse`.
**Where**: `frontend/src/features/documents/actions/delete-document-action.ts`
**Depends on**: T19
**Reuses**: `delete-account-action.ts`
**Requirement**: DOC-08

**Done when**:

- [x] Success revalidates `/documents`
- [x] Failure returns backend message (e.g. "Documento não encontrado.")
- [x] Unit tests pass (≥ 2)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add delete document server action`

---

### T21: Implement reprocessDocumentAction

**What**: `POST /documents/:id/reprocess`, revalidate, `ActionResponse<KnowledgeDocument>`.
**Where**: `frontend/src/features/documents/actions/reprocess-document-action.ts`
**Depends on**: T20
**Reuses**: `delete-document-action.ts`
**Requirement**: DOC-09

**Done when**:

- [x] Success revalidates `/documents` and returns the `PENDING` document
- [x] Failure returns backend message
- [x] Unit tests pass (≥ 2)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add reprocess document server action`

---

### T22: Add Badge and Table primitives

**What**: shadcn/ui `badge.tsx` and `table.tsx` using `cva`/`cn` and semantic tokens.
**Where**: `frontend/src/components/ui/badge.tsx`, `frontend/src/components/ui/table.tsx`
**Depends on**: None
**Reuses**: existing `button.tsx`
**Requirement**: DOC-07

**Done when**:

- [x] No literal green classes; tokens only
- [x] Gate passes: frontend build + lint

**Tests**: none
**Gate**: build
**Commit**: `feat(ui): add badge and table primitives`

---

### T23: Implement DocumentStatusBadge

**What**: Badge showing the status label with a variant per status.
**Where**: `frontend/src/features/documents/components/document-status-badge.tsx`
**Depends on**: T22
**Reuses**: `DOCUMENT_STATUS_LABELS` (T16)
**Requirement**: DOC-07

**Done when**:

- [x] Renders the label for each of the four statuses
- [x] Unit tests pass (≥ 1)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add document status badge`

---

### T24: Implement DocumentUploadForm

**What**: Client form: file input (multiple, `accept=".pdf,.txt,.md"`), RHF + Zod `onTouched`, "Enviar"/"Enviando...", success message and clearing, error keeps selection.
**Where**: `frontend/src/features/documents/components/document-upload-form.tsx`
**Depends on**: T23
**Reuses**: `account-form.tsx`
**Requirement**: DOC-03

**Done when**:

- [x] Invalid selection shows the schema message and does not call the action
- [x] While pending the button is disabled with "Enviando..."
- [x] Success clears selection and shows "Documentos enviados para processamento."
- [x] Failure shows the backend message and keeps the files
- [x] Unit tests pass (≥ 4)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add document upload form`

---

### T25: Implement DeleteDocumentDialog

**What**: "Excluir" trigger → dialog "Excluir documento?" with file name, "Cancelar"/"Excluir", error inside the dialog.
**Where**: `frontend/src/features/documents/components/delete-document-dialog.tsx`
**Depends on**: T24
**Reuses**: `delete-account-dialog.tsx`
**Requirement**: DOC-08

**Done when**:

- [x] Opens with the title and file name
- [x] Confirm calls the action with the id and closes on success
- [x] Cancel closes without calling the action
- [x] Failure keeps the dialog open with the message
- [x] Unit tests pass (≥ 4)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add delete document confirmation dialog`

---

### T26: Implement ReprocessDocumentButton

**What**: "Reprocessar" button calling the action, disabled while pending, showing errors.
**Where**: `frontend/src/features/documents/components/reprocess-document-button.tsx`
**Depends on**: T25
**Reuses**: `reprocessDocumentAction` (T21)
**Requirement**: DOC-09

**Done when**:

- [x] Click calls the action with the id
- [x] Failure shows the backend message
- [x] Unit tests pass (≥ 2)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add reprocess document button`

---

### T27: Implement DocumentList

**What**: Table with name, status badge, `dd/MM/yyyy HH:mm` date, error message and actions; empty state; `router.refresh()` every 10 s while pending.
**Where**: `frontend/src/features/documents/components/document-list.tsx`
**Depends on**: T26
**Reuses**: T16, T23, T25, T26
**Requirement**: DOC-07, DOC-08, DOC-09

**Done when**:

- [x] Shows file name, label and formatted date per row
- [x] `FAILED` row shows its `errorMessage` and "Reprocessar"; other statuses do not show "Reprocessar"
- [x] Empty list shows "Nenhum documento enviado ainda."
- [x] With a pending document, refreshes after 10 s (fake timers); with none, never refreshes; resumes when re-rendered with a `PENDING` document
- [x] Unit tests pass (≥ 6)
- [x] Gate passes: frontend `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add document list with status polling`

---

### T28: Create /documents page and loading state

**What**: Server page: breadcrumb, title, `DocumentUploadForm`, `DocumentList` or "Não foi possível carregar os documentos."; `loading.tsx` skeleton.
**Where**: `frontend/src/app/(dashboard)/documents/page.tsx`, `frontend/src/app/(dashboard)/documents/loading.tsx`, `frontend/src/app/(dashboard)/documents/page.spec.tsx`
**Depends on**: T27
**Reuses**: `account/page.tsx`
**Requirement**: DOC-07

**Done when**:

- [x] Failed `getDocuments` renders the error text instead of the list
- [x] Successful `getDocuments` renders the list
- [x] Unit tests pass (≥ 2)
- [x] Gate passes: frontend build + lint + `npm test`

**Tests**: unit
**Gate**: quick
**Commit**: `feat(documents): add documents dashboard page`

---

### T29: Write the learning document

**What**: Portuguese, file-by-file walkthrough of the flow plus RAG / BullMQ / `@nestjs/bullmq` concepts, with mermaid diagrams and how to run it locally.
**Where**: `docs/document-upload-flow.md`
**Depends on**: None
**Reuses**: design.md diagrams
**Requirement**: DOC-10

**Done when**:

- [x] Mentions every file this feature created or changed, in request order
- [x] Explains extraction, chunking, embeddings, pgvector, queue, job, worker, attempts, backoff, `registerQueue`, `@Processor`/`WorkerHost`, `@InjectQueue`
- [x] Check C44 command passes

**Tests**: none
**Gate**: build
**Commit**: `docs: explain the document upload and ingestion flow`

---

## Checks

**C1** - `POST /documents` with a `.txt`, a `.md` and a `.pdf` responds `201`, writes each file at `uploads/<tenantId>/<documentId><ext>`, creates `PENDING` rows with the original names and enqueues one `{ documentId, tenantId }` job per document (DOC-01, AC 1)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents > saves files, creates PENDING documents and enqueues one job each

**C2** - `POST /documents` with no file responds `400` "Envie ao menos um arquivo." and saves nothing (DOC-02, AC 2)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents > rejects a request without files with 400

**C3** - `POST /documents` with 6 files responds `400` "Envie no máximo 5 arquivos por vez." and saves nothing (DOC-02, AC 3)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents > rejects more than 5 files with 400

**C4** - `POST /documents` with a `.docx`, or a `.pdf` not starting with `%PDF-`, responds `400` "Tipo de arquivo não suportado. Envie PDF, TXT ou MD." and saves nothing, even when the other files are valid (DOC-02, AC 4)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents > rejects unsupported or fake PDF files with 400 and saves nothing

**C5** - `POST /documents` with a file of 10 MB + 1 byte responds `413` "Arquivo maior que 10 MB." and saves nothing (DOC-02, AC 5)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents > rejects a file over 10 MB with 413

**C6** - `POST /documents` without a JWT responds `401` and saves nothing (DOC-02, AC 6)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents > returns 401 without a token

**C7** - A `tenantId` form field naming another tenant is ignored: the documents belong to the JWT's tenant (DOC-01, AC 7)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents > ignores a tenantId form field and uses the JWT tenant

**C8** - Document responses carry `id`, `filename`, `status`, `errorMessage`, `createdAt` and no `filePath` or `tenantId` (DOC-01, AC 8)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > GET /documents > returns only the caller's documents newest first without filePath or tenantId

**C9** - After a successful upload the form clears its selection and shows "Documentos enviados para processamento." (DOC-03, AC 9)
Proof: run frontend-unit | ✓ DocumentUploadForm > clears the selection and shows the success message after upload

**C10** - `uploadDocumentsAction` forwards the `FormData` to `POST /documents` and revalidates `/documents`, so the new rows appear as "Pendente" (DOC-03, AC 9)
Proof: run frontend-unit | ✓ uploadDocumentsAction > forwards files to POST /documents and revalidates /documents

**C11** - Selecting a `.docx`, a file over 10 MB or 6 files shows the matching message under the input and does not call the action (DOC-03, AC 10)
Proof: run frontend-unit | ✓ DocumentUploadForm > shows the validation message and does not submit invalid files

**C12** - The schema rejects 0 files, 6 files, an unsupported extension and a file over 10 MB with the backend's exact messages (DOC-03, AC 10)
Proof: run frontend-unit | ✓ documentFilesSchema > rejects each invalid selection with the backend message

**C13** - While uploading, "Enviar" is disabled and reads "Enviando..." (DOC-03, AC 11)
Proof: run frontend-unit | ✓ DocumentUploadForm > disables the button with Enviando... while uploading

**C14** - A failed upload shows the backend message and keeps the selected files (DOC-03, AC 12)
Proof: run frontend-unit | ✓ DocumentUploadForm > shows the backend error and keeps the selected files

**C15** - The worker sets the document to `PROCESSING` before extracting text (DOC-04, AC 13)
Proof: run backend-unit | ✓ IngestionService > sets PROCESSING before extracting text

**C16** - `chunkText` returns chunks of at most 1000 characters overlapping by 200, dropping whitespace-only chunks (DOC-04, AC 14)
Proof: run backend-unit | ✓ chunkText > splits into chunks of at most 1000 chars overlapping by 200

**C17** - Chunks are numbered from `chunkIndex` 0 (DOC-04, AC 14)
Proof: run backend-unit | ✓ IngestionService > inserts chunks numbered from 0 with tenantId, documentId and 384-length embeddings

**C18** - In one transaction the worker deletes old chunks, inserts the new ones and sets `READY` with `errorMessage` null (DOC-04, AC 15)
Proof: run backend-unit | ✓ IngestionService > replaces chunks and sets READY inside one transaction

**C19** - Processing the same document twice leaves only the last run's chunks (DOC-04, AC 16)
Proof: run backend-unit | ✓ IngestionService > keeps only the chunks of the last run when processed twice

**C20** - A file with no text throws `UnrecoverableError` "Nenhum texto encontrado no arquivo." and inserts no chunk (DOC-05, AC 17)
Proof: run backend-unit | ✓ IngestionService > throws UnrecoverableError and inserts nothing when the file has no text

**C21** - An `UnrecoverableError` makes the processor mark `FAILED` with its message (DOC-05, AC 17)
Proof: run backend-unit | ✓ RagIngestionProcessor > marks FAILED with the message of an UnrecoverableError

**C22** - An error on attempt 1 or 2 of 3 leaves the document untouched and is rethrown for retry (DOC-05, AC 18)
Proof: run backend-unit | ✓ RagIngestionProcessor > rethrows without marking FAILED before the last attempt

**C23** - The job options are `attempts: 3` with exponential backoff (DOC-05, AC 18)
Proof: run backend-unit | ✓ DocumentsService > enqueues each job with attempts 3 and exponential backoff

**C24** - An error on attempt 3 of 3 marks `FAILED` "Falha ao processar o arquivo." (DOC-05, AC 19)
Proof: run backend-unit | ✓ RagIngestionProcessor > marks FAILED with Falha ao processar o arquivo. on the last attempt

**C25** - A job whose document no longer exists for the tenant ends without writing (DOC-05, AC 20)
Proof: run backend-unit | ✓ IngestionService > returns without writing when the document no longer exists for the tenant

**C26** - Every worker query filters by `documentId` and `tenantId` (DOC-04, AC 21)
Proof: run backend-unit | ✓ IngestionService > filters every query by documentId and tenantId

**C27** - The embedding pipeline is created once and reused across calls (DOC-04, AC 22)
Proof: run backend-unit | ✓ EmbeddingProvider > creates the pipeline once and reuses it

**C28** - `GET /documents` returns only the caller's documents, newest first (DOC-06, AC 23)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > GET /documents > returns only the caller's documents newest first without filePath or tenantId

**C29** - Each row shows file name, status label and `dd/MM/yyyy HH:mm` date (DOC-07, AC 24)
Proof: run frontend-unit | ✓ DocumentList > shows file name, status label and formatted date per row

**C30** - A `FAILED` row shows its `errorMessage` (DOC-07, AC 25)
Proof: run frontend-unit | ✓ DocumentList > shows the error message and Reprocessar only on FAILED rows

**C31** - An empty list shows "Nenhum documento enviado ainda." (DOC-07, AC 26)
Proof: run frontend-unit | ✓ DocumentList > shows the empty state

**C32** - When loading fails the page shows "Não foi possível carregar os documentos." (DOC-07, AC 27)
Proof: run frontend-unit | ✓ DocumentsPage > shows the load error instead of the list

**C33** - With a `PENDING`/`PROCESSING` document the list refreshes every 10 seconds (DOC-07, AC 28)
Proof: run frontend-unit | ✓ DocumentList > refreshes every 10 seconds while a document is pending

**C34** - With no pending document the list never refreshes on a timer (DOC-07, AC 29)
Proof: run frontend-unit | ✓ DocumentList > does not refresh when no document is pending

**C35** - `DELETE /documents/:id` removes the row, its chunks (cascade) and its file, responding `200` (DOC-08, AC 30)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > DELETE /documents/:id > deletes the document and its file

**C36** - Deleting another tenant's or an unknown id responds `404` "Documento não encontrado." and deletes nothing (DOC-08, AC 31)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > DELETE /documents/:id > returns 404 for another tenant's document

**C37** - Deleting a document whose file is missing still responds `200` (DOC-08, AC 32)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > DELETE /documents/:id > returns 200 and deletes the row even when the file is already missing on disk

**C38** - "Excluir" opens "Excluir documento?" naming the file, with "Cancelar" and "Excluir" (DOC-08, AC 33)
Proof: run frontend-unit | ✓ DeleteDocumentDialog > opens the confirmation naming the file

**C39** - Confirming calls the delete action with the id and closes the dialog (DOC-08, AC 34)
Proof: run frontend-unit | ✓ DeleteDocumentDialog > deletes and closes on confirm

**C40** - "Cancelar" closes without deleting (DOC-08, AC 35)
Proof: run frontend-unit | ✓ DeleteDocumentDialog > closes without deleting on cancel

**C41** - A failed delete keeps the dialog open with the backend message (DOC-08, AC 36)
Proof: run frontend-unit | ✓ DeleteDocumentDialog > keeps the dialog open and shows the error on failure

**C42** - Reprocessing an own `FAILED` document sets `PENDING`, clears `errorMessage`, enqueues a job and responds `200` (DOC-09, AC 37)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents/:id/reprocess > requeues a FAILED document as PENDING

**C43** - Reprocessing a non-`FAILED` document responds `409` "Somente documentos com falha podem ser reprocessados." and enqueues nothing (DOC-09, AC 38)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents/:id/reprocess > returns 409 for a document that is not FAILED

**C44** - The learning document exists in Portuguese and names every file of the feature plus the RAG and BullMQ concepts (DOC-10, AC 43-44)
Proof: `test -f docs/document-upload-flow.md && for t in queues.constants.ts document.interface.ts ingestion-job.interface.ts document-file.validator.ts document-storage.provider.ts documents.service.ts document-upload.interceptor.ts documents.controller.ts documents.module.ts text-chunker.ts text-extractor.provider.ts embedding.provider.ts ingestion.service.ts rag-ingestion.processor.ts rag.module.ts app.module.ts next.config.ts document-status.ts document-files-schema.ts get-documents.ts upload-documents-action.ts delete-document-action.ts reprocess-document-action.ts document-status-badge.tsx document-upload-form.tsx delete-document-dialog.tsx reprocess-document-button.tsx document-list.tsx page.tsx Chunking Embedding pgvector BullMQ registerQueue @Processor WorkerHost @InjectQueue attempts backoff; do grep -q -- "$t" docs/document-upload-flow.md || { echo "missing: $t"; exit 1; }; done`

**C45** - Reprocessing another tenant's or an unknown id responds `404` "Documento não encontrado." (DOC-09, AC 39)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > POST /documents/:id/reprocess > returns 404 for another tenant's document

**C46** - "Reprocessar" appears only on `FAILED` rows (DOC-09, AC 40)
Proof: run frontend-unit | ✓ DocumentList > shows the error message and Reprocessar only on FAILED rows

**C47** - "Reprocessar" calls the reprocess action with the id, and the list resumes the 10 s refresh once it holds a `PENDING` row (DOC-09, AC 41)
Proof: run frontend-unit | ✓ DocumentList > resumes refreshing when a document becomes pending

**C48** - "Reprocessar" calls the action with the document id (DOC-09, AC 41)
Proof: run frontend-unit | ✓ ReprocessDocumentButton > calls the reprocess action with the document id

**C49** - A non-UUID `:id` on delete or reprocess responds `400` (DOC-02, AC 42)
Proof: run backend-e2e | ✓ DocumentsController (e2e) > DELETE /documents/:id > returns 400 for a non-UUID id

---

## Handoff

The feature's live state, written as it happens - a compaction gives no warning.

**Settled mid-build:** execution mode - user answered "sim" to "aprova o design e as 29 tarefas, e quer que eu rode os lotes com sub-agentes" (4 batches: P1, P2, P3, P4+P5)
**Dispatched:** verifier at a42ad13 (returned)
**Walked:** none

---

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3 → Phase 4 → Phase 5

Phase 1:  T1 → T2 → T3 → T4 → T5 → T6 → T7
Phase 2:  T8 → T9 → T10 → T11 → T12 → T13
Phase 3:  T14 → T15 → T16 → T17 → T18 → T19 → T20 → T21
Phase 4:  T22 → T23 → T24 → T25 → T26 → T27 → T28
Phase 5:  T29
```
