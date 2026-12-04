# Document Upload Specification

**Approved**: 2026-12-04 - user: "Bom, siga para o proximo no passo"

## Problem Statement

A tenant has no way to feed its knowledge base: the `documents` and `document_chunks` tables exist, but there is no endpoint, worker or screen that uses them. The widget's RAG answers depend on these chunks, so upload and ingestion come before chat. This feature delivers the path from "pick a file in the dashboard" to "chunks with embeddings in pgvector, document marked `READY`".

## Goals

- [ ] A signed-in tenant uploads 1 to 5 PDF, TXT or MD files (≤ 10 MB each) from `/documents` and sees each one listed with status `PENDING`.
- [ ] The `rag-ingestion` worker turns each upload into chunks with 384-dimension embeddings stored in `document_chunks`, and marks the document `READY` or `FAILED` with a reason.
- [ ] The tenant sees status changes without reloading (polling every 10 s while work is pending), deletes documents and reprocesses failed ones.

## Out of Scope

| Feature | Reason |
| --- | --- |
| DOCX, HTML, images, OCR | User chose PDF, TXT and MD only. |
| Vector search / chat answers | Separate `chat` feature; this feature only writes chunks. |
| SSE / websockets for status | User chose polling every 10 seconds. |
| Cloud storage (S3/MinIO) | Global rule in `AGENTS.md`: local disk under `uploads/<tenantId>/`. |
| Document preview, download or rename | Not requested. |
| Duplicate-content detection | Not requested; the same file can be uploaded twice and becomes two documents. |
| Pagination of the document list | MVP tenants hold few documents; list returns all of the tenant's documents. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Feature depth | Upload, list, BullMQ job and ingestion worker (extract → chunk → embed → `READY`/`FAILED`) | User answer: "Upload + worker". | y |
| Accepted files | `.pdf`, `.txt`, `.md`, up to 10 MB each | User answer: "PDF, TXT, MD até 10 MB". | y |
| Extra actions | Delete (with confirmation), reprocess `FAILED`, multiple files per upload | User answer: "Excluir documento, Reprocessar FAILED, Vários arquivos por vez". | y |
| Status refresh | Poll every 10 seconds while any document is `PENDING` or `PROCESSING`; stop when none is | User answer: "Pooling a cada 10 segundos". | y |
| Files per upload | Maximum 5 files per request | Keeps one request ≤ 50 MB through the Next.js Server Action body limit. | y (spec approved) |
| How a file type is checked | Extension (`.pdf`, `.txt`, `.md`, case-insensitive); PDFs must also start with the `%PDF-` bytes | Browsers send unreliable MIME types for `.md`; the magic-byte check stops renamed binaries from reaching the PDF parser. | y (spec approved) |
| Invalid file in a batch | The whole request is rejected and nothing is saved or queued | One response, no partial state for the user to untangle. | y (spec approved) |
| Stored file name | `uploads/<tenantId>/<documentId><ext>`; the original name is kept only in `documents.filename` | Avoids path traversal and collisions from user-supplied names. | y (spec approved) |
| Embedding model | `Xenova/paraphrase-multilingual-MiniLM-L12-v2` (384 dimensions, mean pooling, normalized), loaded once per process | Matches the existing `vector(384)` column and handles Portuguese content. | y (spec approved) |
| Chunking | ~1000 characters per chunk with 200 characters of overlap; whitespace-only chunks dropped | Common default for small embedding models. | y (spec approved) |
| Retries | Job `attempts: 3`, exponential backoff starting at 5 s; the document stays `PROCESSING` between attempts and becomes `FAILED` only after the last one | `backend/AGENTS.md` rule 9 (attempts + exponential backoff). | y (spec approved) |
| File with no extractable text | Marked `FAILED` at once (no retry) with `errorMessage` "Nenhum texto encontrado no arquivo." | Retrying cannot produce text. | y (spec approved) |
| Document deleted while its job runs | The job ends without error and writes nothing | Deleting is the user's latest intent. | y (spec approved) |
| Reprocess on a non-`FAILED` document | `409 Conflict` | Only failed documents have something to retry; re-queuing a `READY` one would duplicate work. | y (spec approved) |
| Rate limiting | The global default throttle (60 requests / 60 s) applies; no extra limit on document routes | Authenticated routes, polling at 10 s uses 6 requests/min. | y (spec approved) |
| Learning document | At the end, `docs/document-upload-flow.md` explains the whole flow file by file, for someone who never used RAG or BullMQ in Nest | User request: "GERE UM .MD EXPLICANDO TODO O FLUXO BEM DETALHADO ARQUIVO POR ARQUIVO PARA QUE EU ENTENDA". | y |
| Observability | The worker logs document id, tenant id, chunk count and failure reason with the Nest `Logger`; no file content is logged | Enough to debug ingestion without leaking tenant data. | y (spec approved) |
| Concurrency | Worker concurrency 1; idempotency by deleting the document's old chunks and inserting the new ones in one transaction | Local embedding is CPU-bound; one transaction keeps chunks consistent if a job is retried. | y (spec approved) |

**Open questions:** none - all resolved or logged above (required before the spec is confirmed).

---

## User Stories

### P1: Upload documents to the knowledge base ⭐ MVP

**User Story**: As a signed-in tenant, I want to send PDF, TXT and MD files from the dashboard so that the widget can answer from them.

**Why P1**: Without uploaded documents there is nothing to retrieve.

**Acceptance Criteria**:

1. WHEN a signed-in tenant sends `POST /documents` as `multipart/form-data` with 1 to 5 files in field `files`, each `.pdf`, `.txt` or `.md` and at most 10 MB, THEN the backend SHALL save each file at `uploads/<tenantId>/<documentId><ext>`, create one `documents` row per file with status `PENDING` and the original file name, enqueue one `rag-ingestion` job per document with `{ documentId, tenantId }`, and respond `201` with the created documents.
2. IF the request has no file THEN the backend SHALL respond `400` with message "Envie ao menos um arquivo." and save nothing.
3. IF the request has more than 5 files THEN the backend SHALL respond `400` with message "Envie no máximo 5 arquivos por vez." and save nothing.
4. IF any file has an extension other than `.pdf`, `.txt` or `.md`, or a `.pdf` file does not start with `%PDF-`, THEN the backend SHALL respond `400` with message "Tipo de arquivo não suportado. Envie PDF, TXT ou MD." and save nothing.
5. IF any file is larger than 10 MB THEN the backend SHALL respond `413` with message "Arquivo maior que 10 MB." and save nothing.
6. IF `POST /documents` is called without a valid JWT THEN the backend SHALL respond `401` and save nothing.
7. The backend SHALL take the `tenantId` of every document route only from the JWT, never from body, query or form fields.
8. The document returned by any route SHALL contain `id`, `filename`, `status`, `errorMessage` and `createdAt`, and SHALL NOT contain `filePath` or `tenantId`.
9. WHEN a tenant on `/documents` selects 1 to 5 valid files and uses "Enviar" THEN the dashboard SHALL send them, clear the selection, show "Documentos enviados para processamento." and list the new documents with status "Pendente".
10. IF the tenant selects a file that is not PDF, TXT or MD, a file over 10 MB, or more than 5 files, THEN the dashboard SHALL show the matching message from criteria 3-5 under the file input and SHALL NOT send the request.
11. WHILE the upload request is in progress the dashboard SHALL disable "Enviar" and show the label "Enviando...".
12. IF the upload request fails THEN the dashboard SHALL show the backend's message and keep the selected files.

**Independent Test**: Sign in, upload a `.txt` file on `/documents`, see it listed as "Pendente"; the file exists under `uploads/<tenantId>/` and a job is in the `rag-ingestion` queue.

---

### P1: Ingest documents into pgvector ⭐ MVP

**User Story**: As a tenant, I want each uploaded document turned into searchable chunks so that the widget can retrieve them.

**Why P1**: A `PENDING` document is useless to RAG.

**Acceptance Criteria**:

13. WHEN the worker takes a job THEN it SHALL set the tenant's document to `PROCESSING` before extracting text.
14. WHEN the worker extracts text from a `.txt`, `.md` or `.pdf` file THEN it SHALL split it into chunks of at most 1000 characters with 200 characters of overlap, drop whitespace-only chunks, and number them from `chunkIndex` 0.
15. WHEN chunks are ready THEN the worker SHALL, in one transaction, delete the document's existing `document_chunks`, insert each chunk with its `tenantId`, `documentId`, `chunkIndex`, `content` and a 384-number embedding, and set the document to `READY` with `errorMessage` null.
16. WHEN the same document is processed twice THEN `document_chunks` SHALL hold only the chunks of the last run.
17. IF a file yields no non-whitespace text THEN the worker SHALL set the document to `FAILED` with `errorMessage` "Nenhum texto encontrado no arquivo." and SHALL NOT retry the job.
18. IF processing throws on an attempt that is not the last of 3 THEN the worker SHALL leave the document `PROCESSING` and let BullMQ retry with exponential backoff.
19. IF processing throws on the last of 3 attempts THEN the worker SHALL set the document to `FAILED` with `errorMessage` "Falha ao processar o arquivo." and insert no chunks.
20. IF the job's document no longer exists for that `tenantId` THEN the worker SHALL finish the job without error and write nothing.
21. The worker SHALL read and write documents and chunks filtered by both `documentId` and the job's `tenantId`.
22. The embedding model SHALL be loaded once per process and reused by every job.

**Independent Test**: Upload a TXT with known text; after the worker runs the document is `READY` and `document_chunks` holds its chunks with 384-dimension vectors; upload an empty TXT and see `FAILED` with "Nenhum texto encontrado no arquivo.".

---

### P1: See documents and their status ⭐ MVP

**User Story**: As a tenant, I want to see my documents and where each one is in processing so that I know what the widget already knows.

**Why P1**: The user needs to know whether ingestion worked.

**Acceptance Criteria**:

23. WHEN a signed-in tenant calls `GET /documents` THEN the backend SHALL respond `200` with only that tenant's documents, newest `createdAt` first.
24. WHEN a tenant opens `/documents` THEN the dashboard SHALL list each document's file name, status label ("Pendente", "Processando", "Pronto", "Falhou") and upload date in `dd/MM/yyyy HH:mm`.
25. WHERE a document is `FAILED` the dashboard SHALL show its `errorMessage` in that document's row.
26. WHEN the tenant has no documents THEN the dashboard SHALL show "Nenhum documento enviado ainda.".
27. IF loading the list fails THEN the dashboard SHALL show "Não foi possível carregar os documentos." instead of the list.
28. WHILE at least one listed document is `PENDING` or `PROCESSING` the dashboard SHALL refetch the list every 10 seconds.
29. WHILE no listed document is `PENDING` or `PROCESSING` the dashboard SHALL NOT refetch the list on a timer.

**Independent Test**: Open `/documents` with one `PENDING` document, watch it change to "Pronto" within 10 s of the worker finishing, and see the network refetch stop.

---

### P2: Delete a document

**User Story**: As a tenant, I want to delete a document so that the widget stops answering from it.

**Why P2**: Needed to correct mistakes, but the knowledge base works without it.

**Acceptance Criteria**:

30. WHEN a signed-in tenant calls `DELETE /documents/:id` for its own document THEN the backend SHALL delete the document row, its `document_chunks` and its file on disk, and respond `200`.
31. IF the document does not exist or belongs to another tenant THEN `DELETE /documents/:id` SHALL respond `404` with message "Documento não encontrado." and delete nothing.
32. IF the file is already missing from disk THEN `DELETE /documents/:id` SHALL still delete the row and respond `200`.
33. WHEN the tenant uses "Excluir" on a row THEN the dashboard SHALL open a dialog asking "Excluir documento?" naming the file, with "Cancelar" and "Excluir".
34. WHEN the tenant confirms "Excluir" in the dialog THEN the dashboard SHALL delete the document, close the dialog and remove the row from the list.
35. WHEN the tenant uses "Cancelar" THEN the dashboard SHALL close the dialog and keep the document.
36. IF the delete fails THEN the dashboard SHALL keep the dialog open and show the backend's message in it.

**Independent Test**: Delete a `READY` document; its row, chunks and file are gone; deleting another tenant's id returns 404.

---

### P2: Reprocess a failed document

**User Story**: As a tenant, I want to retry a failed document so that a transient error does not force me to upload it again.

**Why P2**: Recovers from transient failures; uploading again is a workaround.

**Acceptance Criteria**:

37. WHEN a signed-in tenant calls `POST /documents/:id/reprocess` for its own `FAILED` document THEN the backend SHALL set it to `PENDING` with `errorMessage` null, enqueue a `rag-ingestion` job, and respond `200` with the document.
38. IF the document is not `FAILED` THEN `POST /documents/:id/reprocess` SHALL respond `409` with message "Somente documentos com falha podem ser reprocessados." and enqueue nothing.
39. IF the document does not exist or belongs to another tenant THEN `POST /documents/:id/reprocess` SHALL respond `404` with message "Documento não encontrado.".
40. WHERE a document is `FAILED` the dashboard SHALL show a "Reprocessar" button in its row, and SHALL NOT show it for other statuses.
41. WHEN the tenant uses "Reprocessar" THEN the dashboard SHALL show the row as "Pendente" and resume the 10-second refetch.

**Independent Test**: Force a document to `FAILED`, use "Reprocessar", see it go "Pendente" → "Pronto".

---

### P2: Learn how the flow works

**User Story**: As the developer, I want one document explaining the upload → queue → worker → pgvector flow file by file so that I learn RAG ingestion and BullMQ in NestJS.

**Why P2**: The project exists to learn; the code alone does not teach.

**Acceptance Criteria**:

43. WHEN the last code task is done THEN the repository SHALL contain `docs/document-upload-flow.md`, written in Portuguese, that walks the flow from the file input to the `READY` status and explains every file this feature created or changed, in the order a request passes through them.
44. The document SHALL explain, with this project's code as the example, what RAG ingestion is (text extraction, chunking, embeddings, pgvector), what BullMQ is (queue, job, worker/processor, attempts, backoff) and how `@nestjs/bullmq` wires them into Nest.

**Independent Test**: Open `docs/document-upload-flow.md`; every file listed in the design's components appears with an explanation.

---

## Edge Cases

- IF `:id` is not a UUID THEN `DELETE /documents/:id` and `POST /documents/:id/reprocess` SHALL respond `400`. (criterion 42)
- WHEN a file name contains `../` or path separators THEN the backend SHALL store it only as `documents.filename` and never use it in a disk path (covered by criterion 1's path rule).
- WHEN a tenant is deleted THEN its documents and chunks go by the existing `ON DELETE CASCADE` and its `uploads/<tenantId>/` folder by the auth-flow account deletion (existing behaviour, no new work).

---

## Requirement Traceability

| Requirement ID | Story | Criteria | Phase | Status |
| --- | --- | --- | --- | --- |
| DOC-01 | P1: Upload | 1, 7, 8 | Design | Pending |
| DOC-02 | P1: Upload | 2, 3, 4, 5, 6, 42 | Design | Pending |
| DOC-03 | P1: Upload (dashboard) | 9, 10, 11, 12 | Design | Pending |
| DOC-04 | P1: Ingest | 13, 14, 15, 16, 21, 22 | Design | Pending |
| DOC-05 | P1: Ingest failures | 17, 18, 19, 20 | Design | Pending |
| DOC-06 | P1: List (backend) | 23 | Design | Pending |
| DOC-07 | P1: List (dashboard) | 24, 25, 26, 27, 28, 29 | Design | Pending |
| DOC-08 | P2: Delete | 30, 31, 32, 33, 34, 35, 36 | Design | Pending |
| DOC-09 | P2: Reprocess | 37, 38, 39, 40, 41 | Design | Pending |
| DOC-10 | P2: Learning document | 43, 44 | Design | Pending |

**Coverage:** 44 criteria, 10 requirements, 0 mapped to tasks yet.

---

## Sources

- User answers in this session (scope, file types, actions, polling) - settle the decisions marked `y` above.
- `AGENTS.md`, `backend/AGENTS.md`, `frontend/AGENTS.md` - flows, module layout, multitenancy and queue rules.
- `backend/src/infra/database/schema.ts` - existing `documents` / `document_chunks` tables and `vector(384)`.

---

## Success Criteria

- [ ] A TXT, an MD and a PDF uploaded together all reach "Pronto" without a page reload.
- [ ] No document route or worker query reads another tenant's rows (proved by tests with two tenants).
