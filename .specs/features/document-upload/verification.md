# Document Upload verification

**Verdict**: PASS
**Proofs**: `proofs.md` at 66e7454
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `documents.e2e-spec.ts` `POST /documents > saves files, creates PENDING documents and enqueues one job each` | yes |
| C2 | `documents.e2e-spec.ts` `POST /documents > rejects a request without files with 400` | yes |
| C3 | `documents.e2e-spec.ts` `POST /documents > rejects more than 5 files with 400` | yes |
| C4 | `documents.e2e-spec.ts` `POST /documents > rejects unsupported or fake PDF files with 400 and saves nothing` | yes |
| C5 | `documents.e2e-spec.ts` `POST /documents > rejects a file over 10 MB with 413` | yes |
| C6 | `documents.e2e-spec.ts` `POST /documents > returns 401 without a token` | yes |
| C7 | `documents.e2e-spec.ts` `POST /documents > ignores a tenantId form field and uses the JWT tenant` | yes |
| C8 | `documents.e2e-spec.ts` `GET /documents > returns only the caller's documents newest first without filePath or tenantId` | yes |
| C9 | `document-upload-form.spec.tsx` `DocumentUploadForm > clears the selection and shows the success message after upload` | yes |
| C10 | `upload-documents-action.spec.ts` `uploadDocumentsAction > forwards files to POST /documents and revalidates /documents` | yes |
| C11 | `document-upload-form.spec.tsx` `DocumentUploadForm > shows the validation message and does not submit invalid files` | yes |
| C12 | `document-files-schema.spec.ts` `documentFilesSchema > rejects each invalid selection with the backend message` | yes |
| C13 | `document-upload-form.spec.tsx` `DocumentUploadForm > disables the button with Enviando... while uploading` | yes |
| C14 | `document-upload-form.spec.tsx` `DocumentUploadForm > shows the backend error and keeps the selected files` | yes |
| C15 | `ingestion.service.spec.ts` `IngestionService > sets PROCESSING before extracting text` | yes |
| C16 | `text-chunker.spec.ts` `chunkText > splits into chunks of at most 1000 chars overlapping by 200` | yes |
| C17 | `ingestion.service.spec.ts` `IngestionService > inserts chunks numbered from 0 with tenantId, documentId and 384-length embeddings` | yes |
| C18 | `ingestion.service.spec.ts` `IngestionService > replaces chunks and sets READY inside one transaction` | yes |
| C19 | `ingestion.service.spec.ts` `IngestionService > keeps only the chunks of the last run when processed twice` | yes |
| C20 | `ingestion.service.spec.ts` `IngestionService > throws UnrecoverableError and inserts nothing when the file has no text` | yes |
| C21 | `rag-ingestion.processor.spec.ts` `RagIngestionProcessor > marks FAILED with the message of an UnrecoverableError` | yes |
| C22 | `rag-ingestion.processor.spec.ts` `RagIngestionProcessor > rethrows without marking FAILED before the last attempt` | yes |
| C23 | `documents.service.spec.ts` `DocumentsService > enqueues each job with attempts 3 and exponential backoff` | yes |
| C24 | `rag-ingestion.processor.spec.ts` `RagIngestionProcessor > marks FAILED with Falha ao processar o arquivo. on the last attempt` | yes |
| C25 | `ingestion.service.spec.ts` `IngestionService > returns without writing when the document no longer exists for the tenant` | yes |
| C26 | `ingestion.service.spec.ts` `IngestionService > filters every query by documentId and tenantId` | yes |
| C27 | `embedding.provider.spec.ts` `EmbeddingProvider > creates the pipeline once and reuses it` | yes |
| C28 | `documents.e2e-spec.ts` `GET /documents > returns only the caller's documents newest first without filePath or tenantId` | yes |
| C29 | `document-list.spec.tsx` `DocumentList > shows file name, status label and formatted date per row` | yes |
| C30 | `document-list.spec.tsx` `DocumentList > shows the error message and Reprocessar only on FAILED rows` | yes |
| C31 | `document-list.spec.tsx` `DocumentList > shows the empty state` | yes |
| C32 | `page.spec.tsx` `DocumentsPage > shows the load error instead of the list` | yes |
| C33 | `document-list.spec.tsx` `DocumentList > refreshes every 10 seconds while a document is pending` | yes |
| C34 | `document-list.spec.tsx` `DocumentList > does not refresh when no document is pending` | yes |
| C35 | `documents.e2e-spec.ts` `DELETE /documents/:id > deletes the document and its file` | yes |
| C36 | `documents.e2e-spec.ts` `DELETE /documents/:id > returns 404 for another tenant's document` | yes |
| C37 | `documents.e2e-spec.ts` `DELETE /documents/:id > returns 200 and deletes the row even when the file is already missing on disk` | yes |
| C38 | `delete-document-dialog.spec.tsx` `DeleteDocumentDialog > opens the confirmation naming the file` | yes |
| C39 | `delete-document-dialog.spec.tsx` `DeleteDocumentDialog > deletes and closes on confirm` | yes |
| C40 | `delete-document-dialog.spec.tsx` `DeleteDocumentDialog > closes without deleting on cancel` | yes |
| C41 | `delete-document-dialog.spec.tsx` `DeleteDocumentDialog > keeps the dialog open and shows the error on failure` | yes |
| C42 | `documents.e2e-spec.ts` `POST /documents/:id/reprocess > requeues a FAILED document as PENDING` | yes |
| C43 | `documents.e2e-spec.ts` `POST /documents/:id/reprocess > returns 409 for a document that is not FAILED` | yes |
| C44 | `docs/document-upload-flow.md` shell check (file existence, all 29 filenames and 10 RAG/BullMQ concepts) | yes |
| C45 | `documents.e2e-spec.ts` `POST /documents/:id/reprocess > returns 404 for another tenant's document` | yes |
| C46 | `document-list.spec.tsx` `DocumentList > shows the error message and Reprocessar only on FAILED rows` | yes |
| C47 | `document-list.spec.tsx` `DocumentList > resumes refreshing when a document becomes pending` | yes |
| C48 | `reprocess-document-button.spec.tsx` `ReprocessDocumentButton > calls the reprocess action with the document id` | yes |
| C49 | `documents.e2e-spec.ts` `DELETE /documents/:id > returns 400 for a non-UUID id` | yes |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| C37 passes even if missing-file deletion breaks, because `storage.remove` is mocked and HTTP `200` is not asserted | `backend/src/modules/documents/documents.service.spec.ts:312-328` mocks `storage.remove` as `vi.fn().mockResolvedValue(undefined)`; removing `{ force: true }` in `DocumentStorageProvider.remove` would not fail C37, and C37 does not verify `DELETE /documents/:id` responding `200` | Add an e2e test in `backend/test/documents.e2e-spec.ts` that seeds a document whose `filePath` is absent on disk, sends `DELETE /documents/:id`, asserts `200` and row deletion using the real `DocumentStorageProvider`, and update C37's proof in `tasks.md` to select that e2e test | 66e7454 (C37) |
