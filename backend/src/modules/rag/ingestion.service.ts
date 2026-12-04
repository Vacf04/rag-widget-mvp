import { Inject, Injectable, Logger } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import { and, eq } from 'drizzle-orm';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '../../infra/database/database.module.js';
import { documentChunks, documents } from '../../infra/database/schema.js';
import { DocumentStorageProvider } from '../documents/providers/document-storage.provider.js';
import type { IngestionJobData } from './interfaces/ingestion-job.interface.js';
import { EmbeddingProvider } from './providers/embedding.provider.js';
import { chunkText } from './providers/text-chunker.js';
import { TextExtractorProvider } from './providers/text-extractor.provider.js';

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly storage: DocumentStorageProvider,
    private readonly textExtractor: TextExtractorProvider,
    private readonly embeddingProvider: EmbeddingProvider,
  ) {}

  async ingest(data: IngestionJobData): Promise<void> {
    const [doc] = await this.db
      .update(documents)
      .set({ status: 'PROCESSING' })
      .where(
        and(
          eq(documents.id, data.documentId),
          eq(documents.tenantId, data.tenantId),
        ),
      )
      .returning({
        id: documents.id,
        filename: documents.filename,
        filePath: documents.filePath,
      });

    if (!doc) {
      this.logger.log(
        `Skipping ingestion: document=${data.documentId} tenant=${data.tenantId} no longer exists`,
      );
      return;
    }

    const buffer = await this.storage.read(doc.filePath);
    const text = await this.textExtractor.extract(buffer, doc.filename);
    const chunks = chunkText(text);

    if (chunks.length === 0) {
      throw new UnrecoverableError('Nenhum texto encontrado no arquivo.');
    }

    const embeddings = await this.embeddingProvider.embed(chunks);

    await this.db.transaction(async (tx) => {
      await tx
        .delete(documentChunks)
        .where(
          and(
            eq(documentChunks.documentId, data.documentId),
            eq(documentChunks.tenantId, data.tenantId),
          ),
        );

      await tx.insert(documentChunks).values(
        chunks.map((content, chunkIndex) => ({
          tenantId: data.tenantId,
          documentId: data.documentId,
          chunkIndex,
          content,
          embedding: embeddings[chunkIndex],
        })),
      );

      await tx
        .update(documents)
        .set({ status: 'READY', errorMessage: null })
        .where(
          and(
            eq(documents.id, data.documentId),
            eq(documents.tenantId, data.tenantId),
          ),
        );
    });

    this.logger.log(
      `Ingested document=${data.documentId} tenant=${data.tenantId} chunks=${chunks.length}`,
    );
  }

  async markFailed(data: IngestionJobData, message: string): Promise<void> {
    await this.db
      .update(documents)
      .set({ status: 'FAILED', errorMessage: message })
      .where(
        and(
          eq(documents.id, data.documentId),
          eq(documents.tenantId, data.tenantId),
        ),
      );
  }
}
