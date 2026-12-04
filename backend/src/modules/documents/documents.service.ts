import { InjectQueue } from '@nestjs/bullmq';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import { and, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '../../infra/database/database.module.js';
import { documents } from '../../infra/database/schema.js';
import {
  RAG_INGESTION_JOB_NAME,
  RAG_INGESTION_JOB_OPTIONS,
  RAG_INGESTION_QUEUE,
} from '../../infra/queues/queues.constants.js';
import type { IngestionJobData } from '../rag/interfaces/ingestion-job.interface.js';
import type {
  DocumentView,
  UploadedDocumentFile,
} from './interfaces/document.interface.js';
import {
  getDocumentExtension,
  validateDocumentFiles,
} from './providers/document-file.validator.js';
import { DocumentStorageProvider } from './providers/document-storage.provider.js';

const DOCUMENT_VIEW_SELECTION = {
  id: documents.id,
  filename: documents.filename,
  status: documents.status,
  errorMessage: documents.errorMessage,
  createdAt: documents.createdAt,
};

@Injectable()
export class DocumentsService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    @InjectQueue(RAG_INGESTION_QUEUE)
    private readonly ingestionQueue: Queue<IngestionJobData>,
    private readonly storage: DocumentStorageProvider,
  ) {}

  async upload(
    tenantId: string,
    files: UploadedDocumentFile[],
  ): Promise<DocumentView[]> {
    validateDocumentFiles(files);

    const savedPaths: string[] = [];
    const rowsToInsert: Array<{
      id: string;
      tenantId: string;
      filename: string;
      filePath: string;
      status: 'PENDING';
    }> = [];

    let created: DocumentView[];

    try {
      for (const file of files) {
        const id = randomUUID();
        const ext = getDocumentExtension(file.originalname);
        const filePath = await this.storage.save(
          tenantId,
          id,
          ext,
          file.buffer,
        );
        savedPaths.push(filePath);
        rowsToInsert.push({
          id,
          tenantId,
          filename: file.originalname,
          filePath,
          status: 'PENDING',
        });
      }

      created = await this.db
        .insert(documents)
        .values(rowsToInsert)
        .returning(DOCUMENT_VIEW_SELECTION);
    } catch (error) {
      if (savedPaths.length > 0) {
        await Promise.allSettled(
          savedPaths.map((filePath) => this.storage.remove(filePath)),
        );
      }
      throw error;
    }

    for (const doc of created) {
      await this.ingestionQueue.add(
        RAG_INGESTION_JOB_NAME,
        { documentId: doc.id, tenantId },
        RAG_INGESTION_JOB_OPTIONS,
      );
    }

    return created;
  }

  async list(tenantId: string): Promise<DocumentView[]> {
    return this.db
      .select(DOCUMENT_VIEW_SELECTION)
      .from(documents)
      .where(eq(documents.tenantId, tenantId))
      .orderBy(desc(documents.createdAt));
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const [deleted] = await this.db
      .delete(documents)
      .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
      .returning({
        id: documents.id,
        filePath: documents.filePath,
      });

    if (!deleted) {
      throw new NotFoundException('Documento não encontrado.');
    }

    await this.storage.remove(deleted.filePath);
  }

  async reprocess(tenantId: string, id: string): Promise<DocumentView> {
    const [existing] = await this.db
      .select({
        id: documents.id,
        status: documents.status,
      })
      .from(documents)
      .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Documento não encontrado.');
    }

    if (existing.status !== 'FAILED') {
      throw new ConflictException(
        'Somente documentos com falha podem ser reprocessados.',
      );
    }

    const [updated] = await this.db
      .update(documents)
      .set({
        status: 'PENDING',
        errorMessage: null,
      })
      .where(and(eq(documents.id, id), eq(documents.tenantId, tenantId)))
      .returning(DOCUMENT_VIEW_SELECTION);

    if (!updated) {
      throw new NotFoundException('Documento não encontrado.');
    }

    await this.ingestionQueue.add(
      RAG_INGESTION_JOB_NAME,
      { documentId: updated.id, tenantId },
      RAG_INGESTION_JOB_OPTIONS,
    );

    return updated;
  }
}
