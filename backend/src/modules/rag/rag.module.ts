import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import {
  RAG_INGESTION_JOB_OPTIONS,
  RAG_INGESTION_QUEUE,
} from '../../infra/queues/queues.constants.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { IngestionService } from './ingestion.service.js';
import { EmbeddingProvider } from './providers/embedding.provider.js';
import { TextExtractorProvider } from './providers/text-extractor.provider.js';
import { RagIngestionProcessor } from './rag-ingestion.processor.js';
import { VectorSearchService } from './vector-search.service.js';

@Module({
  imports: [
    BullModule.registerQueue({
      name: RAG_INGESTION_QUEUE,
      defaultJobOptions: RAG_INGESTION_JOB_OPTIONS,
    }),
    DocumentsModule,
  ],
  providers: [
    RagIngestionProcessor,
    IngestionService,
    TextExtractorProvider,
    EmbeddingProvider,
    VectorSearchService,
  ],
  exports: [VectorSearchService],
})
export class RagModule {}
