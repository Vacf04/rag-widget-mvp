import { Inject, Injectable } from '@nestjs/common';
import { and, asc, cosineDistance, eq, gte, sql } from 'drizzle-orm';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '../../infra/database/database.module.js';
import { documentChunks, documents } from '../../infra/database/schema.js';
import {
  DEFAULT_SIMILARITY_THRESHOLD,
  DEFAULT_VECTOR_TOP_K,
  type VectorSearchChunk,
  type VectorSearchOptions,
} from './interfaces/vector-search.interface.js';
import { EmbeddingProvider } from './providers/embedding.provider.js';

@Injectable()
export class VectorSearchService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly embeddingProvider: EmbeddingProvider,
  ) {}

  async search(
    tenantId: string,
    query: string,
    options?: VectorSearchOptions,
  ): Promise<VectorSearchChunk[]> {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length === 0) {
      return [];
    }

    const topK = options?.topK ?? DEFAULT_VECTOR_TOP_K;
    const minSimilarity = options?.minSimilarity ?? DEFAULT_SIMILARITY_THRESHOLD;

    const [queryEmbedding] = await this.embeddingProvider.embed([trimmedQuery]);
    if (!queryEmbedding) {
      return [];
    }

    const distance = cosineDistance(documentChunks.embedding, queryEmbedding);
    const similarity = sql<number>`1 - (${distance})`;

    const rows = await this.db
      .select({
        id: documentChunks.id,
        documentId: documentChunks.documentId,
        chunkIndex: documentChunks.chunkIndex,
        content: documentChunks.content,
        similarity,
      })
      .from(documentChunks)
      .innerJoin(documents, eq(documentChunks.documentId, documents.id))
      .where(
        and(
          eq(documentChunks.tenantId, tenantId),
          eq(documents.tenantId, tenantId),
          eq(documents.status, 'READY'),
          gte(similarity, minSimilarity),
        ),
      )
      .orderBy(asc(distance))
      .limit(topK);

    return rows.map((row) => ({
      id: row.id,
      documentId: row.documentId,
      chunkIndex: row.chunkIndex,
      content: row.content,
      similarity: Number(row.similarity),
    }));
  }
}
