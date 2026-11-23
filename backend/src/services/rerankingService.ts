import OpenAI from 'openai';
import { env } from '../config/env';
import { PDFChunk, Citation } from '../types/rag';

const openai = new OpenAI({
  apiKey: env.API_KEY,
});

export class RerankingService {
  /**
   * Rerank chunks based on relevance to query using cross-encoder approach
   * Uses GPT-4 to score relevance
   */
  async rerankChunks(
    query: string,
    chunks: { chunk: PDFChunk; score: number }[],
    topK: number = 5
  ): Promise<Citation[]> {
    if (chunks.length === 0) return [];

    // If we have fewer chunks than topK, return all
    if (chunks.length <= topK) {
      return chunks.map(({ chunk, score }) => ({
        pageNumber: chunk.pageNumber,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        relevanceScore: score,
        section: chunk.metadata?.section,
        clause: chunk.metadata?.clause,
      }));
    }

    // Use GPT-4 to rerank by scoring each chunk's relevance
    const citations: Citation[] = [];

    try {
      // Create a prompt for GPT to score relevance
      const chunksText = chunks
        .map(({ chunk }, index) => `[${index}] Page ${chunk.pageNumber}: ${chunk.content.substring(0, 500)}...`)
        .join('\n\n');

      const prompt = `You are a relevance scorer. Given a query and a list of document chunks, score each chunk's relevance to the query from 0.0 to 1.0.

Query: "${query}"

Chunks:
${chunksText}

Return a JSON array of scores in the same order as the chunks, where each score is between 0.0 and 1.0.
Example: [0.9, 0.3, 0.7, 0.1, ...]

Only return the JSON array, nothing else.`;

      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'You are a relevance scoring system. Return only a JSON array of numbers between 0.0 and 1.0.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.1,
      });

      const content = response.choices[0]?.message?.content || '[]';
      
      // Try to parse as JSON array first
      let scores: number[] = [];
      try {
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed)) {
          scores = parsed;
        } else if (parsed.scores && Array.isArray(parsed.scores)) {
          scores = parsed.scores;
        } else if (typeof parsed === 'object') {
          // Try to extract array from object
          const values = Object.values(parsed);
          if (values.length > 0 && typeof values[0] === 'number') {
            scores = values as number[];
          }
        }
      } catch {
        // If parsing fails, try to extract numbers from text
        const numberMatches = content.match(/[\d.]+/g);
        if (numberMatches) {
          scores = numberMatches.map(Number).filter(n => !isNaN(n) && n >= 0 && n <= 1);
        }
      }
      
      // Fallback: use original similarity scores if we don't have enough scores
      if (scores.length !== chunks.length) {
        scores = chunks.map(({ score }) => score);
      }

      // Combine chunks with reranked scores
      const reranked = chunks
        .map(({ chunk, score: originalScore }, index) => ({
          chunk,
          score: scores[index] !== undefined ? scores[index] : originalScore || 0,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);

      return reranked.map(({ chunk, score }) => ({
        pageNumber: chunk.pageNumber,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        relevanceScore: score,
        section: chunk.metadata?.section,
        clause: chunk.metadata?.clause,
      }));
    } catch (error) {
      console.error('Error in reranking:', error);
      // Fallback to original similarity scores
      return chunks
        .sort((a, b) => b.score - a.score)
        .slice(0, topK)
        .map(({ chunk, score }) => ({
          pageNumber: chunk.pageNumber,
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          relevanceScore: score,
          section: chunk.metadata?.section,
          clause: chunk.metadata?.clause,
        }));
    }
  }

  /**
   * Simple keyword-based reranking (fallback)
   */
  simpleRerank(
    query: string,
    chunks: { chunk: PDFChunk; score: number }[],
    topK: number = 5
  ): Citation[] {
    const queryWords = query.toLowerCase().split(/\s+/);
    
    const reranked = chunks
      .map(({ chunk, score }) => {
        const content = chunk.content.toLowerCase();
        // Count keyword matches
        const keywordMatches = queryWords.filter(word => 
          content.includes(word)
        ).length;
        // Boost score based on keyword matches
        const boostedScore = score + (keywordMatches / queryWords.length) * 0.2;
        
        return {
          chunk,
          score: Math.min(boostedScore, 1.0),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return reranked.map(({ chunk, score }) => ({
      pageNumber: chunk.pageNumber,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      relevanceScore: score,
      section: chunk.metadata?.section,
      clause: chunk.metadata?.clause,
    }));
  }
}

export const rerankingService = new RerankingService();
