# RAG System Implementation Guide

## Overview
A complete Retrieval Augmented Generation (RAG) system has been implemented for PDF-based question answering with the following features:

## Backend Implementation ✅

### Services Created:
1. **PDFService** (`backend/src/services/pdfService.ts`)
   - Parses PDF files
   - Chunks text with page number tracking
   - Detects HR documents
   - Manages document storage

2. **EmbeddingService** (`backend/src/services/embeddingService.ts`)
   - Generates embeddings using OpenAI
   - Calculates cosine similarity
   - Finds similar chunks

3. **RerankingService** (`backend/src/services/rerankingService.ts`)
   - Reranks results by relevance using GPT-4
   - Fallback keyword-based reranking

4. **MemoryService** (`backend/src/services/memoryService.ts`)
   - Manages conversation sessions
   - Generates summaries
   - Retrieves context from previous sessions

5. **GuardrailsService** (`backend/src/services/guardrailsService.ts`)
   - Filters sensitive HR-related queries
   - Prevents personal information requests

6. **RAGService** (`backend/src/services/ragService.ts`)
   - Orchestrates the complete RAG pipeline
   - Retrieves → Reranks → Generates answers

### API Endpoints:
- `POST /api/pdf/upload` - Upload PDF documents
- `GET /api/pdf/documents` - List all documents
- `GET /api/pdf/documents/:id` - Get document details
- `DELETE /api/pdf/documents/:id` - Delete document
- `POST /api/rag/query` - Query the RAG system
- `POST /api/sessions` - Create new session
- `GET /api/sessions` - List all sessions
- `GET /api/sessions/:id` - Get session details
- `DELETE /api/sessions/:id` - Delete session

## Frontend Implementation ✅

### Components Created:
1. **PDFUpload** (`frontend/src/components/PDFUpload.tsx`)
   - Upload PDF files
   - List and manage documents
   - Select documents for querying

2. **ChatMessage** (Updated)
   - Displays citations with page numbers
   - Shows relevance scores
   - Displays section/clause information

### API Services:
- `uploadPDF()` - Upload PDF files
- `listDocuments()` - Get all documents
- `queryRAG()` - Query RAG system
- `createSession()` - Create new session
- `listSessions()` - Get all sessions

## Next Steps to Complete Integration:

### 1. Update App.tsx to Use RAG
Replace the `handleSendMessage` function to use RAG queries when documents are available:

```typescript
import { queryRAG } from './services/api'
import { Document } from './types/rag'

// Add state for selected documents
const [selectedDocuments, setSelectedDocuments] = useState<string[]>([])

// Update handleSendMessage to use RAG
const handleSendMessage = async (content: string) => {
  // ... existing code ...
  
  // If documents are selected, use RAG
  if (selectedDocuments.length > 0) {
    try {
      const response = await queryRAG({
        query: content,
        sessionId: currentChatId || undefined,
        documentIds: selectedDocuments,
      })
      
      // Add assistant message with citations
      const assistantMessage: Message = {
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        content: response.answer,
        timestamp: new Date(),
      }
      
      // Store citations separately (you may need to extend Message type)
      // ... update chat with message and citations
    } catch (error) {
      // Handle error
    }
  } else {
    // Use existing streaming logic for non-RAG queries
  }
}
```

### 2. Add PDF Upload to Sidebar
Update `Sidebar.tsx` to include the PDFUpload component:

```typescript
import PDFUpload from './PDFUpload'

// Add to Sidebar component
<PDFUpload
  onDocumentSelected={setSelectedDocuments}
  selectedDocuments={selectedDocuments}
/>
```

### 3. Update Message Type to Include Citations
Extend the `Message` type in `frontend/src/types/index.ts`:

```typescript
import { Citation } from './rag'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  citations?: Citation[]  // Add this
}
```

### 4. Pass Citations to ChatMessage
Update the message rendering in App.tsx:

```typescript
{messages.map((message) => (
  <ChatMessage
    key={message.id}
    message={message}
    citations={message.citations}  // Add this
    onEdit={handleEditMessage}
    onRegenerate={handleRegenerateMessage}
  />
))}
```

## Testing the System:

1. **Start Backend:**
   ```bash
   cd backend
   npm install
   npm run dev
   ```

2. **Start Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. **Test Flow:**
   - Upload a PDF document
   - Select the document
   - Ask questions like:
     - "What is the purpose of the Application Masters module?"
     - "How do I create a new Service record?"
     - "What are the mandatory fields for creating a Practitioner?"
   - Verify citations appear with page numbers
   - Check that context is maintained across questions

## Features Implemented:

✅ PDF upload and processing
✅ Text chunking with page number tracking
✅ Vector embeddings generation
✅ Similarity search
✅ Reranking by relevance
✅ Citation tracking (page numbers, sections, clauses)
✅ Session history management
✅ Context-aware conversations
✅ Memory/summarization across sessions
✅ HR document guardrails
✅ Frontend PDF upload UI
✅ Citation display in messages

## Notes:

- The system uses OpenAI embeddings (`text-embedding-3-small`)
- Reranking uses GPT-4 for relevance scoring
- Documents are stored in `backend/uploads/` directory
- Sessions are stored in `backend/sessions/` directory
- HR documents are automatically detected and filtered
