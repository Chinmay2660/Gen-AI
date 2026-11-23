import { RAGRequest, RAGResponse, RAGContext, Citation, Message } from '../types/rag';
import { pdfService } from './pdfService';
import { embeddingService } from './embeddingService';
import { rerankingService } from './rerankingService';
import { memoryService } from './memoryService';
import { guardrailsService } from './guardrailsService';
import OpenAI from 'openai';
import { env } from '../config/env';

const openai = new OpenAI({
  apiKey: env.API_KEY,
});

export class RAGService {
  /**
   * Main RAG pipeline: Retrieve, Rerank, Generate
   */
  async processQuery(request: RAGRequest): Promise<RAGResponse> {
    const {
      query,
      sessionId,
      documentIds = [],
      topK = 20,
      rerankTopK = 5,
    } = request;

    // 1. Get or create session
    let session = sessionId 
      ? await memoryService.getSession(sessionId)
      : null;
    
    if (!session) {
      session = await memoryService.createSession(undefined, documentIds);
    }

    // 2. Check guardrails (HR document filtering)
    const guardrailCheck = await guardrailsService.checkQuery(query, documentIds);
    if (!guardrailCheck.allowed) {
      return {
        answer: guardrailCheck.message || 'This query cannot be processed due to content restrictions.',
        citations: [],
        sessionId: session.id,
        contextUsed: [],
      };
    }

    // 3. Load documents and get all chunks
    const allChunks = await this.loadDocumentChunks(documentIds);
    
    if (allChunks.length === 0) {
      return {
        answer: 'No documents available. Please upload PDF documents first.',
        citations: [],
        sessionId: session.id,
        contextUsed: [],
      };
    }

    // 4. Generate query embedding
    const queryEmbedding = await embeddingService.generateQueryEmbedding(query);

    // 5. Similarity search
    const similarChunks = await embeddingService.findSimilarChunks(
      queryEmbedding,
      allChunks,
      topK
    );

    // 6. Rerank for relevance
    const citations = await rerankingService.rerankChunks(
      query,
      similarChunks,
      rerankTopK
    );

    // 7. Get conversation history for context
    const conversationHistory = await memoryService.getConversationHistory(
      session.id,
      5
    );

    // 8. Get context from previous sessions (memory)
    const memoryContext = await memoryService.buildContextFromMemory(
      query,
      session.id,
      documentIds
    );

    // 9. Build RAG context
    const ragContext: RAGContext = {
      query,
      relevantChunks: citations.map(c => ({
        id: `${c.pageNumber}-${c.chunkIndex}`,
        content: c.content,
        pageNumber: c.pageNumber,
        chunkIndex: c.chunkIndex,
        metadata: {
          documentId: '',
          documentName: '',
          section: c.section,
          clause: c.clause,
        },
      })),
      citations,
      conversationHistory,
    };

    // 10. Generate answer using GPT with RAG context
    const answer = await this.generateAnswer(ragContext, memoryContext);

    // 11. Save messages to session
    const userMessage: Message = {
      role: 'user',
      content: query,
      timestamp: new Date(),
    };

    const assistantMessage: Message = {
      role: 'assistant',
      content: answer,
      timestamp: new Date(),
      citations,
    };

    await memoryService.addMessage(session.id, userMessage);
    await memoryService.addMessage(session.id, assistantMessage);

    return {
      answer,
      citations,
      sessionId: session.id,
      contextUsed: citations.map(c => `Page ${c.pageNumber}`),
    };
  }

  /**
   * Load chunks from specified documents
   */
  private async loadDocumentChunks(documentIds: string[]) {
    const allChunks = [];

    if (documentIds.length === 0) {
      // Load all documents if none specified
      const documents = await pdfService.listDocuments();
      for (const doc of documents) {
        allChunks.push(...doc.chunks);
      }
    } else {
      // Load specified documents
      for (const docId of documentIds) {
        const doc = await pdfService.loadDocument(docId);
        if (doc) {
          allChunks.push(...doc.chunks);
        }
      }
    }

    // Generate embeddings for chunks that don't have them
    const chunksWithoutEmbeddings = allChunks.filter(
      chunk => !chunk.embedding || chunk.embedding.length === 0
    );

    if (chunksWithoutEmbeddings.length > 0) {
      const embeddedChunks = await embeddingService.generateEmbeddings(
        chunksWithoutEmbeddings
      );
      
      // Update chunks with embeddings
      for (let i = 0; i < chunksWithoutEmbeddings.length; i++) {
        const index = allChunks.indexOf(chunksWithoutEmbeddings[i]);
        if (index !== -1) {
          allChunks[index] = embeddedChunks[i];
        }
      }
    }

    return allChunks;
  }

  /**
   * Generate answer using GPT with RAG context
   */
  private async generateAnswer(
    context: RAGContext,
    memoryContext: string
  ): Promise<string> {
    const contextText = context.relevantChunks
      .map(
        (chunk, idx) =>
          `[Source ${idx + 1} - Page ${chunk.pageNumber}]:\n${chunk.content}`
      )
      .join('\n\n');

    const conversationHistoryText = context.conversationHistory
      ?.map(msg => `${msg.role}: ${msg.content}`)
      .join('\n') || '';

    let systemPrompt = `You are a helpful assistant that answers questions based on provided documentation.
Always cite the page numbers when referencing information from the documents.
If the answer is not in the provided context, say so clearly.
Be concise and accurate.

For resume/CV documents, answer questions about:
- Work experience, companies, positions, roles
- Skills, technologies, tools
- Education, degrees, certifications
- Projects, achievements, responsibilities
- Any other information present in the resume

Extract and present information clearly from the resume content.`;

    if (memoryContext) {
      systemPrompt += `\n\nPrevious conversation context:\n${memoryContext}`;
    }

    const userPrompt = `Based on the following documentation, answer the question.

Documentation:
${contextText}

${conversationHistoryText ? `\nPrevious conversation:\n${conversationHistoryText}\n` : ''}

Question: ${context.query}

Answer (include page number citations like [Page X] when referencing specific information):`;

    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
        max_tokens: 1000,
      });

      return response.choices[0]?.message?.content || 'Unable to generate answer.';
    } catch (error) {
      console.error('Error generating answer:', error);
      throw error;
    }
  }
}

export const ragService = new RAGService();
