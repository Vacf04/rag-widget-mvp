# Document Upload Design

**Spec**: `.specs/features/document-upload/spec.md`
**Status**: Approved

---

## Architecture Overview

The browser never talks to NestJS directly: the JWT lives in an `httpOnly` cookie (AD-001), so uploads go through a Next.js Server Action that forwards the `FormData` with `apiClient`. NestJS validates and saves the files, writes `PENDING` rows and enqueues one BullMQ job per document. The `rag-ingestion` processor runs **inside the API process** (user choice) and turns each file into chunks + embeddings in pgvector.

```mermaid
flowchart TD
    A[DocumentUploadForm<br/>client component] -->|FormData files| B[uploadDocumentsAction<br/>Server Action]
    B -->|apiClient POST /documents<br/>Bearer JWT| C[DocumentsController<br/>DocumentUploadInterceptor - multer memory]
    C --> D[DocumentsService.upload]
    D -->|validateDocumentFiles| D
    D -->|writeFile| E[(uploads/tenantId/documentId.ext)]
    D -->|INSERT status PENDING| F[(documents)]
    D -->|queue.add ingest| G[(Redis<br/>rag-ingestion queue)]
    G --> H[RagIngestionProcessor<br/>WorkerHost, concurrency 1]
    H --> I[IngestionService.ingest]
    I -->|PROCESSING| F
    I --> J[TextExtractorProvider<br/>txt/md: utf-8, pdf: unpdf]
    J --> K[chunkText 1000/200]
    K --> L[EmbeddingProvider<br/>singleton transformers pipeline]
    L -->|transaction: DELETE old chunks,<br/>INSERT chunks, status READY| M[(document_chunks + documents)]
    I -.->|last attempt or no text| N[status FAILED + errorMessage]
    P[DocumentList client component] -->|router.refresh every 10s<br/>while PENDING/PROCESSING| Q[documents/page.tsx<br/>getDocuments service]
    Q -->|GET /documents| C
```

```mermaid
sequenceDiagram
    participant W as BullMQ Worker
    participant P as RagIngestionProcessor
    participant S as IngestionService
    participant DB as Postgres
    W->>P: process(job {documentId, tenantId})
    P->>S: ingest(data)
    S->>DB: UPDATE documents SET PROCESSING WHERE id AND tenantId
    alt document missing
        S-->>P: return (no-op)
    else
        S->>S: extract → chunk → embed
        alt no text
            S-->>P: throw UnrecoverableError("Nenhum texto encontrado no arquivo.")
        else
            S->>DB: tx: DELETE chunks; INSERT chunks; UPDATE READY
        end
    end
    P-->>W: done / rethrow
    Note over P: on error, if UnrecoverableError or last attempt (3) → S.markFailed(message)
```

**Where the rules run.** File validation (count, extension, size, `%PDF-`), tenant filtering, ordering (`createdAt desc`), status transitions and the 409 rule run in the backend service, covered by unit and e2e tests. The dashboard repeats count/extension/size checks in a Zod schema (unit tested) only to avoid a useless round trip; the polling decision (`hasPendingDocuments`) and status labels live in `features/documents/utils/document-status.ts`, unit tested.

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `documents`, `document_chunks` tables, `document_status` enum, `vector(384)` + HNSW index | `backend/src/infra/database/schema.ts` | Used as is - no migration |
| `DRIZZLE_DB` / `DrizzleDb` | `backend/src/infra/database/database.module.ts` | Injected in `DocumentsService` and `IngestionService` |
| `RAG_INGESTION_QUEUE` | `backend/src/infra/queues/queues.constants.ts` | Queue name; add `RAG_INGESTION_JOB_NAME` and default job options next to it |
| `BullModule.forRootAsync` (Redis connection) | `backend/src/app.module.ts` | Already configured; modules only call `BullModule.registerQueue` |
| Global `JwtAuthGuard` + `@CurrentTenant()` | `backend/src/modules/auth/...` | Every document route is protected by default; `tenantId` comes from `tenant.id` |
| `ApiResponseUtil.success` + `AllExceptionsFilter` | `backend/src/common/...` | Response envelope and error formatting |
| `UPLOAD_DIR` env | `backend/src/common/config/env.config.ts` | Base folder for `uploads/<tenantId>/` |
| `createDbMock` pattern; e2e app bootstrap with fake DB | `backend/src/modules/auth/auth.service.spec.ts`, `backend/test/auth.e2e-spec.ts` | Same testing style for documents; the queue is replaced with a fake via `getQueueToken` |
| `apiClient` (already forwards `FormData` without `Content-Type`) | `frontend/src/lib/api-client.ts` | Upload, list, delete, reprocess calls |
| `getAuthToken` | `frontend/src/features/auth/utils/auth-cookies.ts` | Token for Server Actions, same as `update-account-action.ts` |
| `ActionResponse<T>` / `ApiResponse<T>` | `frontend/src/types/api.ts` | Action and service contracts |
| `Dialog`, `Button`, `Card`, `Input`, `Label` | `frontend/src/components/ui/` | Delete dialog, upload form, list container |
| `delete-account-dialog.tsx` | `frontend/src/features/auth/components/` | Pattern for the confirm-delete dialog and its spec |
| `PageBreadcrumb` + page header layout | `frontend/src/app/(dashboard)/account/page.tsx` | Same page structure for `/documents` |
| Sidebar link `/documents` | `frontend/src/components/layout/sidebar.tsx` | Already present |

### Integration Points

| System | Integration Method |
| --- | --- |
| NestJS app | `DocumentsModule` and `RagModule` added to `AppModule.imports` |
| Redis / BullMQ | `BullModule.registerQueue({ name: RAG_INGESTION_QUEUE, defaultJobOptions })` in both modules (producer and consumer) |
| Postgres / pgvector | Drizzle inserts `embedding: number[]` into `vector(384)` |
| Next.js | New route `app/(dashboard)/documents/page.tsx`; `next.config.ts` raises `experimental.serverActions.bodySizeLimit` to `'55mb'` |

---

## Components

### Backend

#### Queue constants (modify)

- **Purpose**: Single place for the ingestion queue's name, job name and retry policy.
- **Location**: `backend/src/infra/queues/queues.constants.ts`
- **Interfaces**: `RAG_INGESTION_JOB_NAME = 'ingest-document'`; `RAG_INGESTION_JOB_OPTIONS: JobsOptions = { attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: true, removeOnFail: 100 }`
- **Reuses**: existing `RAG_INGESTION_QUEUE`

#### `IngestionJobData` interface

- **Location**: `backend/src/modules/rag/interfaces/ingestion-job.interface.ts`
- **Interfaces**: `{ documentId: string; tenantId: string }`

#### `document.interface.ts`

- **Location**: `backend/src/modules/documents/interfaces/document.interface.ts`
- **Interfaces**: `DocumentStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'`; `DocumentView { id; filename; status; errorMessage: string | null; createdAt: Date }`; `UploadedDocumentFile` (subset of `Express.Multer.File`: `originalname`, `size`, `buffer`)

#### `document-file.validator.ts`

- **Purpose**: Pure validation of the uploaded file list against spec AC 2-5.
- **Location**: `backend/src/modules/documents/providers/document-file.validator.ts`
- **Interfaces**: `validateDocumentFiles(files: UploadedDocumentFile[]): void` - throws `BadRequestException` / `PayloadTooLargeException` with the spec messages; `getDocumentExtension(name: string): '.pdf' | '.txt' | '.md'`; constants `MAX_FILES = 5`, `MAX_FILE_SIZE = 10 * 1024 * 1024`.

#### `DocumentUploadInterceptor`

- **Purpose**: Wraps Nest's `FilesInterceptor('files', MAX_FILES, { storage: memoryStorage(), limits: { fileSize: MAX_FILE_SIZE } })` and rewrites multer errors to the spec messages: `LIMIT_FILE_SIZE` (413) → "Arquivo maior que 10 MB."; `LIMIT_UNEXPECTED_FILE` (more than 5 files) → 400 "Envie no máximo 5 arquivos por vez.".
- **Location**: `backend/src/modules/documents/interceptors/document-upload.interceptor.ts`
- **Reuses**: `@nestjs/platform-express` `FilesInterceptor`

#### `DocumentStorageProvider`

- **Purpose**: All disk access for documents, rooted at `UPLOAD_DIR/<tenantId>/`.
- **Location**: `backend/src/modules/documents/providers/document-storage.provider.ts`
- **Interfaces**:
  - `save(tenantId, documentId, ext, buffer): Promise<string>` - creates the folder, writes `<documentId><ext>`, returns the path
  - `remove(filePath): Promise<void>` - ignores `ENOENT`
  - `read(filePath): Promise<Buffer>` - used by the worker
- **Dependencies**: `ConfigService` (`UPLOAD_DIR`)

#### `DocumentsService`

- **Location**: `backend/src/modules/documents/documents.service.ts`
- **Interfaces**:
  - `upload(tenantId, files): Promise<DocumentView[]>` - validate → generate ids → save files → insert rows (one insert) → enqueue one job each with `queue.add(RAG_INGESTION_JOB_NAME, data, RAG_INGESTION_JOB_OPTIONS)`; if the insert fails, removes the saved files and rethrows
  - `list(tenantId): Promise<DocumentView[]>` - `WHERE tenant_id = $1 ORDER BY created_at DESC`
  - `remove(tenantId, id): Promise<void>` - `DELETE ... WHERE id AND tenantId RETURNING filePath` (chunks cascade) → `404` if none → storage.remove
  - `reprocess(tenantId, id): Promise<DocumentView>` - select by id+tenant → `404`; status ≠ `FAILED` → `409`; update to `PENDING`, `errorMessage` null → enqueue
- **Dependencies**: `DRIZZLE_DB`, `@InjectQueue(RAG_INGESTION_QUEUE) Queue<IngestionJobData>`, `DocumentStorageProvider`

#### `DocumentsController`

- **Location**: `backend/src/modules/documents/documents.controller.ts`
- **Routes**: `POST /documents` (201, interceptor), `GET /documents` (200), `DELETE /documents/:id` (200, `ParseUUIDPipe`), `POST /documents/:id/reprocess` (200, `ParseUUIDPipe`); all return `ApiResponseUtil.success`.

#### `DocumentsModule`

- **Location**: `backend/src/modules/documents/documents.module.ts`
- **Imports**: `BullModule.registerQueue({ name: RAG_INGESTION_QUEUE, defaultJobOptions: RAG_INGESTION_JOB_OPTIONS })`; exports `DocumentStorageProvider` for the worker.

#### `chunkText`

- **Purpose**: Pure character chunker (spec AC 14).
- **Location**: `backend/src/modules/rag/providers/text-chunker.ts`
- **Interfaces**: `chunkText(text: string, size = 1000, overlap = 200): string[]` - normalizes `\r\n`, slides a 1000-char window with step 800, trims each chunk and drops empty ones.

#### `TextExtractorProvider`

- **Location**: `backend/src/modules/rag/providers/text-extractor.provider.ts`
- **Interfaces**: `extract(buffer: Buffer, filename: string): Promise<string>` - `.txt`/`.md` → `buffer.toString('utf-8')`; `.pdf` → `unpdf` `extractText(new Uint8Array(buffer), { mergePages: true })`.
- **Dependencies**: new dependency `unpdf`.

#### `EmbeddingProvider`

- **Location**: `backend/src/modules/rag/providers/embedding.provider.ts`
- **Interfaces**: `embed(texts: string[]): Promise<number[][]>` - lazily creates **one** `pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2')` promise per process (cached in a field), runs it with `{ pooling: 'mean', normalize: true }`, returns `tensor.tolist()`. Batches of 16 texts.
- **Reuses**: `@huggingface/transformers` (already installed)

#### `IngestionService`

- **Location**: `backend/src/modules/rag/ingestion.service.ts`
- **Interfaces**:
  - `ingest(data: IngestionJobData): Promise<void>` - sets `PROCESSING` (`WHERE id AND tenantId RETURNING`); no row → return; read file → extract → chunk → if no chunks throw `UnrecoverableError('Nenhum texto encontrado no arquivo.')` → embed → transaction: delete chunks (`documentId` + `tenantId`), insert chunks, set `READY`, `errorMessage` null
  - `markFailed(data, message): Promise<void>` - `UPDATE ... SET FAILED, errorMessage WHERE id AND tenantId`
- **Dependencies**: `DRIZZLE_DB`, `DocumentStorageProvider`, `TextExtractorProvider`, `EmbeddingProvider`

#### `RagIngestionProcessor`

- **Location**: `backend/src/modules/rag/rag-ingestion.processor.ts`
- **Interfaces**: `@Processor(RAG_INGESTION_QUEUE, { concurrency: 1 }) extends WorkerHost`; `process(job)` calls `ingest`; on error: if `UnrecoverableError` → `markFailed(err.message)`; else if `job.attemptsMade + 1 >= job.opts.attempts` → `markFailed('Falha ao processar o arquivo.')`; always rethrows so BullMQ records the failure and retries when attempts remain. Logs with Nest `Logger`.

#### `RagModule`

- **Location**: `backend/src/modules/rag/rag.module.ts`
- **Imports**: `BullModule.registerQueue(...)`, `DocumentsModule` (for storage). Providers: processor, service, extractor, embedding.

### Frontend

| Component | Location | Purpose |
| --- | --- | --- |
| Types | `frontend/src/features/documents/types/index.ts` | `DocumentStatus`, `KnowledgeDocument { id; filename; status; errorMessage; createdAt: string }` |
| `document-status.ts` | `frontend/src/features/documents/utils/document-status.ts` | `DOCUMENT_STATUS_LABELS`, `hasPendingDocuments(docs)`, `formatDocumentDate(iso)` → `dd/MM/yyyy HH:mm` |
| `document-files-schema.ts` | `frontend/src/features/documents/schemas/document-files-schema.ts` | Zod schema over `File[]` with the backend's messages (count 1-5, extension, ≤ 10 MB) |
| `get-documents.ts` | `frontend/src/features/documents/services/get-documents.ts` | `getDocuments(): Promise<ApiResponse<KnowledgeDocument[]>>` via `apiClient` |
| `upload-documents-action.ts` | `frontend/src/features/documents/actions/` | Receives `FormData`, validates with the schema, forwards to `POST /documents`, `revalidatePath('/documents')` |
| `delete-document-action.ts` | same folder | `DELETE /documents/:id`, revalidate |
| `reprocess-document-action.ts` | same folder | `POST /documents/:id/reprocess`, revalidate |
| `document-upload-form.tsx` | `frontend/src/features/documents/components/` | RHF + Zod (`mode: 'onTouched'`), `<Input type="file" multiple accept=".pdf,.txt,.md">`, "Enviar"/"Enviando...", success and error messages |
| `document-list.tsx` | same folder | Table of documents, empty state, polling `router.refresh()` every 10 s while `hasPendingDocuments` |
| `document-status-badge.tsx` | same folder | Label + color per status (via `Badge`) |
| `delete-document-dialog.tsx` | same folder | "Excluir documento?" dialog with "Cancelar"/"Excluir" and error inside |
| `reprocess-document-button.tsx` | same folder | "Reprocessar" button for `FAILED` rows |
| `badge.tsx`, `table.tsx` | `frontend/src/components/ui/` | shadcn/ui primitives (new) |
| Page | `frontend/src/app/(dashboard)/documents/page.tsx` | Server component: breadcrumb, title, form, list or "Não foi possível carregar os documentos." |
| Loading | `frontend/src/app/(dashboard)/documents/loading.tsx` | Skeleton while the page loads |
| Next config | `frontend/next.config.ts` (modify) | `experimental.serverActions.bodySizeLimit: '55mb'` |

### Learning document

- `docs/document-upload-flow.md` - written last, in Portuguese (spec AC 43-44).

---

## Data Models

No schema change. Rows used:

```typescript
// documents (existing)
{ id: uuid; tenantId: uuid; filename: string; filePath: string;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'; errorMessage: string | null; createdAt: Date }

// document_chunks (existing)
{ id: uuid; tenantId: uuid; documentId: uuid; chunkIndex: number; content: string;
  embedding: number[] /* length 384 */; createdAt: Date }
```

**Relationships**: `document_chunks.document_id → documents.id ON DELETE CASCADE`, so deleting a document removes its chunks.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| No file / >5 files / bad type / not a real PDF | `BadRequestException` before any write | Message under the form; nothing saved |
| File > 10 MB | multer limit → interceptor → `PayloadTooLargeException` | "Arquivo maior que 10 MB." |
| Insert fails after files were written | service removes the written files, rethrows → 500 | Generic error; no orphan files |
| Enqueue fails (Redis down) | error propagates → 500; rows stay `PENDING` | User sees the error; can delete and upload again |
| Worker: no text | `UnrecoverableError` → `FAILED` "Nenhum texto encontrado no arquivo." | Row shows "Falhou" + message |
| Worker: any other error | retry ×3 with backoff, then `FAILED` "Falha ao processar o arquivo." | Row shows "Falhou" + "Reprocessar" |
| Document deleted during the job | `UPDATE ... RETURNING` returns no row → job ends | Nothing |
| Delete / reprocess another tenant's id | query filtered by tenant → `404` | "Documento não encontrado." |
| Reprocess a non-failed document | `409` | Button not shown, so only reachable by API |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| Server Action body limit is 1 MB by default | `frontend/next.config.ts:3` | Every upload above 1 MB fails before reaching NestJS | Set `experimental.serverActions.bodySizeLimit: '55mb'` (5 × 10 MB + multipart overhead) |
| Embedding runs on the API's event loop / CPU | `RagIngestionProcessor` (new) | Slower API responses while a large PDF is embedded | Concurrency 1 and batches of 16; separate worker process is a documented follow-up (user chose same process) |
| First job downloads the model (~120 MB) | `EmbeddingProvider` (new) | First ingestion is slow and needs internet | Logged; the model is cached on disk by transformers afterwards |
| `app.enableCors()` with no options | `backend/src/main.ts:9` | Any origin can call the API with a token | Out of scope here (token is never exposed to the browser); noted for the widget feature |
| Tests cannot load the real model | `EmbeddingProvider` | Unit tests would be slow/flaky | `IngestionService` specs inject a fake `EmbeddingProvider`; the provider itself is tested only for its singleton behaviour with `pipeline` mocked |
| Date rendered on server and client may differ by timezone | `document-list.tsx` | Hydration warning | Format inside a `<time>` with `suppressHydrationWarning` |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Where the worker runs | Same process as the API, `@Processor` in `RagModule` | User choice: one command, easier to learn and debug |
| Upload path | Browser → Server Action (`FormData`) → `apiClient` → NestJS | JWT is in an `httpOnly` cookie (AD-001); the browser cannot send it |
| Multer storage | `memoryStorage`, write to disk only after validation | Invalid batches leave nothing on disk (spec AC 2-5) |
| PDF parser | `unpdf` | Maintained, pure JS (pdf.js), typed, no native build |
| Last-attempt detection | in `process()` catch: `UnrecoverableError` or `job.attemptsMade + 1 >= job.opts.attempts` | Keeps `PROCESSING` between retries (AC 18) and writes `FAILED` exactly once |
| Status refresh | `router.refresh()` on a 10 s interval in the client list | Re-runs the server component's `getDocuments`; no client-side fetch code or API token in the browser |
