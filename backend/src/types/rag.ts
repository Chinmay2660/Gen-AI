export interface PDFChunk {
  id: string;
  content: string;
  pageNumber: number;
  chunkIndex: number;
  embedding?: number[];
  metadata?: {
    section?: string;
    clause?: string;
    documentId: string;
    documentName: string;
  };
}

export interface Document {
  id: string;
  name: string;
  uploadedAt: Date;
  totalPages: number;
  chunks: PDFChunk[];
  isHRDocument?: boolean;
}

export interface Citation {
  pageNumber: number;
  chunkIndex: number;
  content: string;
  relevanceScore: number;
  section?: string;
  clause?: string;
}

export interface RAGContext {
  query: string;
  relevantChunks: PDFChunk[];
  citations: Citation[];
  conversationHistory?: Message[];
  summary?: string;
}

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  citations?: Citation[];
}

export interface Session {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
  updatedAt: Date;
  summary?: string;
  documentIds: string[];
}

export interface RAGRequest {
  query: string;
  sessionId?: string;
  documentIds?: string[];
  topK?: number;
  rerankTopK?: number;
}

export interface RAGResponse {
  answer: string;
  citations: Citation[];
  sessionId: string;
  contextUsed: string[];
}
