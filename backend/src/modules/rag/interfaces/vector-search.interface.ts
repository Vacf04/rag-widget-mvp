export const DEFAULT_VECTOR_TOP_K = 5;
export const DEFAULT_SIMILARITY_THRESHOLD = 0.35;

export interface VectorSearchOptions {
  topK?: number;
  minSimilarity?: number;
}

export interface VectorSearchChunk {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  similarity: number;
}
