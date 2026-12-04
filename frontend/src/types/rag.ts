export interface Document {
  id: string;
  name: string;
  uploadedAt: string;
  totalPages: number;
  chunksCount: number;
  isHRDocument?: boolean;
  hasFile?: boolean;
}

export interface Citation {
  documentId?: string;
  documentName?: string;
  pageNumber: number;
  chunkIndex: number;
  content: string;
  relevanceScore: number;
  section?: string;
  clause?: string;
}

export interface Session {
  id: string;
  title: string;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
  summary?: string;
  documentIds: string[];
}

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  citations?: Citation[];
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
