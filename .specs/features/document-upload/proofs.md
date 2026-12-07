# document-upload proofs

**HEAD**: 977f972
**Tree**: clean
**Shell**: /bin/sh
**Result**: 51 pass, 0 fail

| Check | Proof | Result |
| --- | --- | --- |
| C1 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents > saves files, creates PENDING documents and e` | pass |
| C2 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents > rejects a request without files with 400` | pass |
| C3 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents > rejects more than 5 files with 400` | pass |
| C4 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents > rejects unsupported or fake PDF files with 4` | pass |
| C5 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents > rejects a file over 10 MB with 413` | pass |
| C6 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents > returns 401 without a token` | pass |
| C7 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents > ignores a tenantId form field and uses the J` | pass |
| C8 | `run backend-e2e / ✓ DocumentsController (e2e) > GET /documents > returns only the caller's documents newest fi` | pass |
| C9 | `run frontend-unit / ✓ DocumentUploadForm > clears the selection and shows the success message after upload` | pass |
| C10 | `run frontend-unit / ✓ uploadDocumentsAction > forwards files to POST /documents and revalidates /documents` | pass |
| C11 | `run frontend-unit / ✓ DocumentUploadForm > shows the validation message and does not submit invalid files` | pass |
| C12 | `run frontend-unit / ✓ documentFilesSchema > rejects each invalid selection with the backend message` | pass |
| C13 | `run frontend-unit / ✓ DocumentUploadForm > disables the button with Enviando... while uploading` | pass |
| C14 | `run frontend-unit / ✓ DocumentUploadForm > shows the backend error and keeps the selected files` | pass |
| C15 | `run backend-unit / ✓ IngestionService > sets PROCESSING before extracting text` | pass |
| C16 | `run backend-unit / ✓ chunkText > splits into chunks of at most 1000 chars overlapping by 200` | pass |
| C17 | `run backend-unit / ✓ IngestionService > inserts chunks numbered from 0 with tenantId, documentId and 384-lengt` | pass |
| C18 | `run backend-unit / ✓ IngestionService > replaces chunks and sets READY inside one transaction` | pass |
| C19 | `run backend-unit / ✓ IngestionService > keeps only the chunks of the last run when processed twice` | pass |
| C20 | `run backend-unit / ✓ IngestionService > throws UnrecoverableError and inserts nothing when the file has no tex` | pass |
| C21 | `run backend-unit / ✓ RagIngestionProcessor > marks FAILED with the message of an UnrecoverableError` | pass |
| C22 | `run backend-unit / ✓ RagIngestionProcessor > rethrows without marking FAILED before the last attempt` | pass |
| C23 | `run backend-unit / ✓ DocumentsService > enqueues each job with attempts 3 and exponential backoff` | pass |
| C24 | `run backend-unit / ✓ RagIngestionProcessor > marks FAILED with Falha ao processar o arquivo. on the last attem` | pass |
| C25 | `run backend-unit / ✓ IngestionService > returns without writing when the document no longer exists for the ten` | pass |
| C26 | `run backend-unit / ✓ IngestionService > filters every query by documentId and tenantId` | pass |
| C27 | `run backend-unit / ✓ EmbeddingProvider > creates the pipeline once and reuses it` | pass |
| C28 | `run backend-e2e / ✓ DocumentsController (e2e) > GET /documents > returns only the caller's documents newest fi` | pass |
| C29 | `run frontend-unit / ✓ DocumentList > shows file name, status label and formatted date per row` | pass |
| C30 | `run frontend-unit / ✓ DocumentList > shows the error message and Reprocessar only on FAILED rows` | pass |
| C31 | `run frontend-unit / ✓ DocumentList > shows the empty state` | pass |
| C32 | `run frontend-unit / ✓ DocumentsPage > shows the load error instead of the list` | pass |
| C33 | `run frontend-unit / ✓ DocumentList > refreshes every 10 seconds while a document is pending` | pass |
| C34 | `run frontend-unit / ✓ DocumentList > does not refresh when no document is pending` | pass |
| C35 | `run backend-e2e / ✓ DocumentsController (e2e) > DELETE /documents/:id > deletes the document and its file` | pass |
| C36 | `run backend-e2e / ✓ DocumentsController (e2e) > DELETE /documents/:id > returns 404 for another tenant's docum` | pass |
| C37 | `run backend-e2e / ✓ DocumentsController (e2e) > DELETE /documents/:id > returns 200 and deletes the row even w` | pass |
| C38 | `run frontend-unit / ✓ DeleteDocumentDialog > opens the confirmation naming the file` | pass |
| C39 | `run frontend-unit / ✓ DeleteDocumentDialog > deletes and closes on confirm` | pass |
| C40 | `run frontend-unit / ✓ DeleteDocumentDialog > closes without deleting on cancel` | pass |
| C41 | `run frontend-unit / ✓ DeleteDocumentDialog > keeps the dialog open and shows the error on failure` | pass |
| C42 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents/:id/reprocess > requeues a FAILED document as ` | pass |
| C43 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents/:id/reprocess > returns 409 for a document tha` | pass |
| C44 | `test -f docs/document-upload-flow.md && for t in queues.constants.ts document.interface.ts ingestion-job.inter` | pass |
| C45 | `run backend-e2e / ✓ DocumentsController (e2e) > POST /documents/:id/reprocess > returns 404 for another tenant` | pass |
| C46 | `run frontend-unit / ✓ DocumentList > shows the error message and Reprocessar only on FAILED rows` | pass |
| C47 | `run frontend-unit / ✓ DocumentList > resumes refreshing when a document becomes pending` | pass |
| C48 | `run frontend-unit / ✓ ReprocessDocumentButton > calls the reprocess action with the document id` | pass |
| C49 | `run backend-e2e / ✓ DocumentsController (e2e) > DELETE /documents/:id > returns 400 for a non-UUID id` | pass |
| Build | `cd backend && npm run build && npm run lint` | pass |
| Build | `cd frontend && NEXT_PUBLIC_API_URL=http://localhost:3001 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run bui` | pass |

## Output

`Run backend-e2e` - exit 0

```
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > POST /documents > returns 401 without a token 9ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > POST /documents > ignores a tenantId form field and uses the JWT tenant 14ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > GET /documents > returns only the caller's documents newest first without filePath or tenantId 12ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > DELETE /documents/:id > deletes the document and its file 17ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > DELETE /documents/:id > returns 200 and deletes the row even when the file is already missing on disk 9ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > DELETE /documents/:id > returns 404 for another tenant's document 9ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > DELETE /documents/:id > returns 400 for a non-UUID id 12ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > POST /documents/:id/reprocess > requeues a FAILED document as PENDING 9ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > POST /documents/:id/reprocess > returns 409 for a document that is not FAILED 8ms
 ✓ test/documents.e2e-spec.ts > DocumentsController (e2e) > POST /documents/:id/reprocess > returns 404 for another tenant's document 8ms

 Test Files  1 passed (1)
      Tests  15 passed (15)
   Start at  18:42:43
   Duration  1.33s (import 70%, tests 23%, transform 6%)
```

`Run frontend-unit` - exit 0

```
 ✓ src/features/documents/components/document-upload-form.spec.tsx > DocumentUploadForm > shows the backend error and keeps the selected files 26ms
 ✓ src/features/documents/utils/document-status.spec.ts > document-status utils > maps each DocumentStatus to its Portuguese label 2ms
 ✓ src/features/documents/utils/document-status.spec.ts > document-status utils > returns true from hasPendingDocuments when any document is PENDING 0ms
 ✓ src/features/documents/utils/document-status.spec.ts > document-status utils > returns true from hasPendingDocuments when any document is PROCESSING 0ms
 ✓ src/features/documents/utils/document-status.spec.ts > document-status utils > returns false from hasPendingDocuments for empty list or only READY/FAILED documents 0ms
 ✓ src/features/documents/utils/document-status.spec.ts > document-status utils > formats an ISO date string as zero-padded dd/MM/yyyy HH:mm 0ms

 Test Files  12 passed (12)
      Tests  41 passed (41)
   Start at  18:42:45
   Duration  2.71s (environment 68%, setup 13%, import 8%, tests 8%, transform 2%, worker 1%)

(!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to become the default in a future major version of Vite:
  - ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1). Use a `.mjs` extension or set `"type": "module"` in the closest package.json
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.
```

`Run backend-unit` - exit 0

```
 ✓ src/modules/documents/documents.service.spec.ts > DocumentsService > throws 409 when reprocessing a PENDING or PROCESSING document and enqueues nothing 1ms
[Nest] 719389  - 04/12/2026, 18:42:50    WARN [RagIngestionProcessor] Ingestion attempt 1/3 failed document=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa tenant=11111111-1111-1111-1111-111111111111: transient read error
[Nest] 719389  - 04/12/2026, 18:42:50    WARN [RagIngestionProcessor] Ingestion attempt 2/3 failed document=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa tenant=11111111-1111-1111-1111-111111111111: transient read error
 ✓ src/modules/rag/rag-ingestion.processor.spec.ts > RagIngestionProcessor > completes without calling markFailed when ingestion succeeds 3ms
 ✓ src/modules/rag/rag-ingestion.processor.spec.ts > RagIngestionProcessor > rethrows without marking FAILED before the last attempt 2ms
 ✓ src/modules/rag/rag-ingestion.processor.spec.ts > RagIngestionProcessor > marks FAILED with Falha ao processar o arquivo. on the last attempt 1ms
 ✓ src/modules/rag/rag-ingestion.processor.spec.ts > RagIngestionProcessor > marks FAILED with the message of an UnrecoverableError 1ms

 Test Files  9 passed (9)
      Tests  52 passed (52)
   Start at  18:42:48
   Duration  1.16s (import 88%, tests 5%, transform 5%, worker 2%)

[Nest] 719389  - 04/12/2026, 18:42:50   ERROR [RagIngestionProcessor] Ingestion failed on final attempt 3/3 document=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa tenant=11111111-1111-1111-1111-111111111111: disk failure
[Nest] 719389  - 04/12/2026, 18:42:50   ERROR [RagIngestionProcessor] Unrecoverable ingestion failure document=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa tenant=11111111-1111-1111-1111-111111111111: Nenhum texto encontrado no arquivo.
```

`test -f docs/document-upload-flow.md && for t in queues.constants.ts document.interface.ts ingestion-job.inter` - exit 0

```
(no output)
```
