import { pdfService } from './pdfService';

export class GuardrailsService {
  private readonly HR_RESTRICTED_KEYWORDS = [
    'salary',
    'compensation',
    'pay',
    'bonus',
    'raise',
    'promotion',
    'termination',
    'firing',
    'layoff',
    'disciplinary action',
    'performance review',
    'evaluation',
    'complaint',
    'grievance',
    'harassment',
    'discrimination',
  ];

  /**
   * Check if query should be allowed based on guardrails
   */
  async checkQuery(
    query: string,
    documentIds: string[]
  ): Promise<{ allowed: boolean; message?: string }> {
    // First check: Ensure documents are provided
    if (!documentIds || documentIds.length === 0) {
      return {
        allowed: false,
        message: 'No documents selected. Please upload and select PDF documents first to ask questions.',
      };
    }

    // Check if documents exist
    const documents = await pdfService.listDocuments();
    const validDocumentIds = documents.map(doc => doc.id);
    const hasValidDocuments = documentIds.some(id => validDocumentIds.includes(id));

    if (!hasValidDocuments) {
      return {
        allowed: false,
        message: 'Selected documents not found. Please select valid PDF documents.',
      };
    }

    // Check if query is related to PDF content
    const isPDFRelated = await this.isQueryRelatedToPDFs(query, documentIds);
    if (!isPDFRelated) {
      return {
        allowed: false,
        message: 'This question is not related to the uploaded PDF documents. Please ask questions only about the content in the uploaded PDFs. For example: "What is the purpose of the Application Masters module?" or "How do I create a new Service record?"',
      };
    }

    // All PDF-related queries are allowed (no HR restrictions)
    return { allowed: true };
  }

  /**
   * Check if query is related to PDF content
   */
  private async isQueryRelatedToPDFs(query: string, documentIds: string[]): Promise<boolean> {
    // Load documents and extract keywords
    const documents = await pdfService.listDocuments();
    const relevantDocs = documents.filter(doc => documentIds.includes(doc.id));
    
    if (relevantDocs.length === 0) return false;

    // Check document types - resumes have different patterns
    const hasResume = relevantDocs.some(doc => 
      doc.name.toLowerCase().includes('resume') || 
      doc.name.toLowerCase().includes('cv') ||
      doc.name.toLowerCase().includes('curriculum')
    );

    // Extract keywords from document names and content (more chunks for better coverage)
    const documentKeywords: string[] = [];
    const resumeKeywords = ['experience', 'company', 'work', 'job', 'position', 'employer', 'skills', 'education', 'degree', 'candidate', 'applicant', 'role', 'responsibility', 'project', 'achievement'];
    
    for (const doc of relevantDocs) {
      // Add document name words
      const nameWords = doc.name.toLowerCase().replace(/\.pdf$/i, '').split(/[\s_-]+/);
      documentKeywords.push(...nameWords);
      
      // For resumes, add resume-specific keywords
      if (hasResume) {
        documentKeywords.push(...resumeKeywords);
      }
      
      // Add content keywords from more chunks (up to 20 chunks for better coverage)
      const sampleChunks = doc.chunks.slice(0, 20);
      for (const chunk of sampleChunks) {
        const words = chunk.content.toLowerCase()
          .split(/\s+/)
          .filter(w => w.length > 3) // Include shorter words too
          .filter(w => !['the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her', 'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'its', 'may', 'new', 'now', 'old', 'see', 'two', 'way', 'who', 'boy', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use'].includes(w));
        documentKeywords.push(...words.slice(0, 15)); // Take more words
      }
    }

    // Check if query contains document-related keywords
    const queryLower = query.toLowerCase();
    const queryWords = queryLower.split(/\s+/).filter(w => w.length > 2); // Include shorter words
    
    // Check for common question patterns that suggest PDF content (expanded for resumes)
    const pdfQuestionPatterns = [
      /what (is|are|does|do|was|were)/i,
      /how (do|does|can|should|to|did|will|many|much|long)/i,
      /where (is|are|can|did|was|were)/i,
      /when (is|are|should|do|did|was|were)/i,
      /why (is|are|does|do|did|was|were)/i,
      /which (is|are|company|companies|experience|experiences|skill|skills|job|jobs|position|positions|employer|employers|degree|degrees|project|projects)/i,
      /who (is|are|was|were|has|have)/i,
      /explain/i,
      /describe/i,
      /tell me (about|what)/i,
      /show me/i,
      /list/i,
      /name/i,
      /module/i,
      /feature/i,
      /function/i,
      /process/i,
      /step/i,
      /procedure/i,
      /guide/i,
      /documentation/i,
    ];

    const hasQuestionPattern = pdfQuestionPatterns.some(pattern => pattern.test(query));
    
    // Check for keyword matches (more lenient)
    const keywordMatches = queryWords.filter(word => 
      documentKeywords.some(keyword => keyword.includes(word) || word.includes(keyword))
    ).length;

    // For resumes, be more lenient - any question pattern or 1+ keyword match
    if (hasResume) {
      return hasQuestionPattern || keywordMatches >= 1;
    }

    // For other documents, require question pattern OR 2+ keyword matches
    return hasQuestionPattern || keywordMatches >= 2;
  }

  /**
   * Check if any of the documents are HR documents
   */
  private async hasHRDocuments(documentIds: string[]): Promise<boolean> {
    if (documentIds.length === 0) {
      // Check all documents
      const documents = await pdfService.listDocuments();
      return documents.some(doc => doc.isHRDocument);
    }

    for (const docId of documentIds) {
      const doc = await pdfService.loadDocument(docId);
      if (doc?.isHRDocument) {
        return true;
      }
    }

    return false;
  }

  /**
   * Check if query requests personal information
   */
  private containsPersonalInfoRequest(query: string): boolean {
    const personalInfoPatterns = [
      /what is (the|my|his|her) (salary|pay|compensation)/i,
      /how much (does|do|did) (.*) (make|earn|get paid)/i,
      /(show|tell|give) (me|us) (.*) (personal|private|confidential) (information|data|details)/i,
      /(who|what) (is|are) (the|my) (employee|staff|person) (.*) (information|details|data)/i,
    ];

    return personalInfoPatterns.some(pattern => pattern.test(query));
  }
}

export const guardrailsService = new GuardrailsService();
