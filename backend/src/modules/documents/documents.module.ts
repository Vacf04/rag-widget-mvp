import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import {
  RAG_INGESTION_JOB_OPTIONS,
  RAG_INGESTION_QUEUE,
} from '../../infra/queues/queues.constants.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';
import { DocumentStorageProvider } from './providers/document-storage.provider.js';

@Module({
  imports: [
    BullModule.registerQueue({
      name: RAG_INGESTION_QUEUE,
      defaultJobOptions: RAG_INGESTION_JOB_OPTIONS,
    }),
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentStorageProvider],
  exports: [DocumentStorageProvider],
})
export class DocumentsModule {}
