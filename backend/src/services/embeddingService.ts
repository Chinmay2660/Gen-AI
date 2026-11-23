import OpenAI from 'openai';
import { env } from '../config/env';
import { PDFChunk } from '../types/rag';

const openai = new OpenAI({
  apiKey: env.API_KEY,
});

export class EmbeddingService {
  private readonly EMBEDDING_MODEL = 'text-embedding-3-small';
  private readonly BATCH_SIZE = 5; // Very small batch size to minimize memory usage

  /**
   * Generate embeddings for text chunks
   */
  async generateEmbeddings(chunks: PDFChunk[]): Promise<PDFChunk[]> {
    if (chunks.length === 0) return chunks;

    const texts = chunks.map(chunk => chunk.content);
    const embeddings: number[][] = [];

    // Process in batches with memory management
    for (let i = 0; i < texts.length; i += this.BATCH_SIZE) {
      const batch = texts.slice(i, i + this.BATCH_SIZE);
      const batchNumber = Math.floor(i / this.BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(texts.length / this.BATCH_SIZE);
      
      console.log(`Processing embedding batch ${batchNumber}/${totalBatches} (${batch.length} items)`);
      
      try {
        const response = await openai.embeddings.create({
          model: this.EMBEDDING_MODEL,
          input: batch,
        });

        const batchEmbeddings = response.data.map(item => item.embedding);
        embeddings.push(...batchEmbeddings);
        
        // Small delay between batches to allow GC
        if (i + this.BATCH_SIZE < texts.length) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      } catch (error) {
        console.error(`Error generating embeddings for batch ${i}:`, error);
        // Fill with empty embeddings if error occurs
        embeddings.push(...batch.map(() => []));
      }
    }

    // Attach embeddings to chunks
    return chunks.map((chunk, index) => ({
      ...chunk,
      embedding: embeddings[index] || [],
    }));
  }

  /**
   * Generate embedding for a single query
   */
  async generateQueryEmbedding(query: string): Promise<number[]> {
    try {
      const response = await openai.embeddings.create({
        model: this.EMBEDDING_MODEL,
        input: query,
      });

      return response.data[0].embedding;
    } catch (error) {
      console.error('Error generating query embedding:', error);
      throw error;
    }
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  cosineSimilarity(vecA: number[], vecB: number[]): number {
    if (vecA.length !== vecB.length) {
      throw new Error('Vectors must have the same length');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    if (denominator === 0) return 0;

    return dotProduct / denominator;
  }

  /**
   * Find most similar chunks using cosine similarity
   */
  async findSimilarChunks(
    queryEmbedding: number[],
    chunks: PDFChunk[],
    topK: number = 10
  ): Promise<{ chunk: PDFChunk; score: number }[]> {
    const scoredChunks = chunks
      .filter(chunk => chunk.embedding && chunk.embedding.length > 0)
      .map(chunk => ({
        chunk,
        score: this.cosineSimilarity(queryEmbedding, chunk.embedding!),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return scoredChunks;
  }
}

export const embeddingService = new EmbeddingService();
