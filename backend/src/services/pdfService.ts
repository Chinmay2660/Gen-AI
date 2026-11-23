import pdfParse from 'pdf-parse';
import { Document, PDFChunk } from '../types/rag';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';
import path from 'path';

const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
const LOCAL_PDFS_DIR = path.join(process.cwd(), 'local-pdfs'); // Directory for local PDFs
const CHUNK_SIZE = 2000; // Characters per chunk
const CHUNK_OVERLAP = 100; // Overlap between chunks
const TEXT_SEGMENT_SIZE = 10000; // Process text in 10k character segments (reduced from 50k)
const CHUNKS_PER_BATCH = 50; // Save chunks to disk in batches of 50

// Ensure upload directory exists
async function ensureUploadDir() {
  try {
    await fs.access(UPLOAD_DIR);
  } catch {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
  }
}

// Ensure local PDFs directory exists
async function ensureLocalPdfsDir() {
  try {
    await fs.access(LOCAL_PDFS_DIR);
  } catch {
    await fs.mkdir(LOCAL_PDFS_DIR, { recursive: true });
  }
}

export class PDFService {
  /**
   * Parse PDF file and extract text with page numbers
   * Memory-optimized: processes and saves chunks incrementally
   */
  async parsePDF(fileBuffer: Buffer, filename: string): Promise<Document> {
    await ensureUploadDir();
    
    console.log('Parsing PDF with pdf-parse...');
    const data = await pdfParse(fileBuffer);
    const documentId = uuidv4();
    
    const totalPages = data.numpages;
    const text = data.text;
    const textLength = text.length;
    
    console.log(`PDF parsed: ${totalPages} pages, ${textLength} characters`);
    
    // Create document structure first (without chunks)
    const document: Document = {
      id: documentId,
      name: filename,
      uploadedAt: new Date(),
      totalPages: totalPages,
      chunks: [], // Will be populated incrementally
      isHRDocument: false,
    };
    
    // Save empty document structure immediately
    await this.saveDocument(document);
    console.log('Document structure saved, starting incremental chunking...');
    
    // Extract values we need before processing
    const textToProcess = text;
    const docId = documentId;
    const docName = filename;
    const pages = totalPages;
    
    // Process chunks incrementally and save to disk immediately
    // Note: data and text will be garbage collected after this function completes
    const totalChunks = await this.chunkAndSaveIncremental(
      textToProcess,
      docId,
      docName,
      pages
    );
    
    // Force GC if available
    if (global.gc) {
      global.gc();
      console.log('Garbage collection forced after chunking');
    }
    
    // Load final document with all chunks
    const finalDocument = await this.loadDocument(documentId);
    if (!finalDocument) {
      throw new Error('Failed to load document after chunking');
    }
    
    console.log(`Chunking complete: ${totalChunks} chunks created and saved`);
    
    return finalDocument;
  }

  /**
   * Save document to storage
   */
  async saveDocument(document: Document): Promise<void> {
    await ensureUploadDir();
    const docPath = path.join(UPLOAD_DIR, `${document.id}.json`);
    await fs.writeFile(docPath, JSON.stringify(document, null, 2));
  }

  /**
   * Chunk text and save incrementally to minimize memory usage
   * Processes text in small segments and saves chunks to disk immediately
   */
  private async chunkAndSaveIncremental(
    text: string,
    documentId: string,
    documentName: string,
    totalPages: number
  ): Promise<number> {
    const textLength = text.length;
    const charsPerPage = Math.ceil(textLength / totalPages);
    
    let chunkIndex = 0;
    let start = 0;
    let processedChars = 0;
    let batchChunks: PDFChunk[] = [];
    
    // Process in very small segments to minimize memory
    while (start < textLength) {
      const segmentEnd = Math.min(start + TEXT_SEGMENT_SIZE, textLength);
      const segment = text.substring(start, segmentEnd);
      
      // Chunk this segment intelligently with proper overlap handling
      let segmentStart = 0;
      while (segmentStart < segment.length) {
        const targetEnd = segmentStart + CHUNK_SIZE;
        let chunkEnd = Math.min(targetEnd, segment.length);
        let chunkText = segment.substring(segmentStart, chunkEnd);
        
        // Try to break at sentence boundaries for better chunks (within last 300 chars)
        if (chunkEnd < segment.length && chunkText.length > 300) {
          const lookbackStart = Math.max(0, chunkText.length - 300);
          const lookbackText = chunkText.substring(lookbackStart);
          const sentenceEnd = Math.max(
            lookbackText.lastIndexOf('. '),
            lookbackText.lastIndexOf('.\n'),
            lookbackText.lastIndexOf('! '),
            lookbackText.lastIndexOf('? '),
            lookbackText.lastIndexOf('.\t')
          );
          
          if (sentenceEnd > 0) {
            chunkEnd = segmentStart + lookbackStart + sentenceEnd + 1;
            chunkText = segment.substring(segmentStart, chunkEnd);
          } else {
            // Try to break at word boundaries
            const wordBoundary = chunkText.lastIndexOf(' ');
            if (wordBoundary > CHUNK_SIZE * 0.6) {
              chunkEnd = segmentStart + wordBoundary;
              chunkText = chunkText.substring(0, wordBoundary);
            }
          }
        }
        
        chunkText = chunkText.trim();
        
        // Only create chunk if it has meaningful content (at least 100 chars to avoid tiny chunks)
        if (chunkText.length >= 100) {
          // Calculate actual position in full text
          const actualStart = start + segmentStart;
          const pageNumber = Math.min(
            Math.floor(actualStart / charsPerPage) + 1,
            totalPages
          );
          
          const chunk: PDFChunk = {
            id: `${documentId}-chunk-${chunkIndex}`,
            content: chunkText,
            pageNumber,
            chunkIndex,
            metadata: {
              documentId,
              documentName,
            },
          };
          
          batchChunks.push(chunk);
          chunkIndex++;
          
          // Save chunks to disk in batches to avoid memory buildup
          if (batchChunks.length >= CHUNKS_PER_BATCH) {
            await this.appendChunksToDocument(documentId, batchChunks);
            batchChunks = []; // Clear batch from memory
            
            // Force GC after each batch save
            if (global.gc) {
              global.gc();
            }
          }
        }
        
        // Move forward with overlap (ensure we always make progress)
        const nextStart = chunkEnd - CHUNK_OVERLAP;
        segmentStart = Math.max(nextStart, segmentStart + Math.floor(CHUNK_SIZE * 0.5)); // Always move forward at least 50% of chunk size
      }
      
      processedChars += (segmentEnd - start);
      const progress = ((processedChars / textLength) * 100).toFixed(1);
      console.log(`Chunking progress: ${progress}% (${chunkIndex} chunks created)`);
      
      // Move to next segment (previous segment will be garbage collected)
      start = segmentEnd;
      
      // Force GC every segment
      if (global.gc) {
        global.gc();
      }
      
      // Small delay to allow GC to process
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    
    // Save any remaining chunks
    if (batchChunks.length > 0) {
      await this.appendChunksToDocument(documentId, batchChunks);
      batchChunks = [];
    }
    
    return chunkIndex;
  }

  /**
   * Append chunks to document on disk (incremental save)
   */
  private async appendChunksToDocument(documentId: string, newChunks: PDFChunk[]): Promise<void> {
    const document = await this.loadDocument(documentId);
    if (!document) {
      throw new Error(`Document ${documentId} not found`);
    }
    
    // Append new chunks
    document.chunks.push(...newChunks);
    
    // Save immediately
    await this.saveDocument(document);
  }

  /**
   * Detect if document is HR-related based on keywords
   */
  private detectHRDocument(text: string, filename: string): boolean {
    const hrKeywords = [
      'employee',
      'hr',
      'human resources',
      'payroll',
      'benefits',
      'leave policy',
      'termination',
      'recruitment',
      'hiring',
      'compensation',
      'salary',
      'performance review',
      'disciplinary',
      'code of conduct',
      'employee handbook',
    ];
    
    const lowerText = text.toLowerCase();
    const lowerFilename = filename.toLowerCase();
    
    return (
      hrKeywords.some(keyword => lowerText.includes(keyword)) ||
      hrKeywords.some(keyword => lowerFilename.includes(keyword))
    );
  }

  /**
   * Load document from storage
   */
  async loadDocument(documentId: string): Promise<Document | null> {
    try {
      const docPath = path.join(UPLOAD_DIR, `${documentId}.json`);
      const data = await fs.readFile(docPath, 'utf-8');
      const document = JSON.parse(data);
      
      // Convert date strings back to Date objects
      document.uploadedAt = new Date(document.uploadedAt);
      document.chunks = document.chunks.map((chunk: any) => ({
        ...chunk,
        metadata: chunk.metadata || {},
      }));
      
      return document;
    } catch (error) {
      console.error(`Error loading document ${documentId}:`, error);
      return null;
    }
  }

  /**
   * Update document chunks (for incremental embedding updates)
   */
  async updateDocumentChunks(documentId: string, chunks: PDFChunk[]): Promise<void> {
    const document = await this.loadDocument(documentId);
    if (!document) {
      throw new Error(`Document ${documentId} not found`);
    }
    
    document.chunks = chunks;
    await this.saveDocument(document);
  }

  /**
   * List all uploaded documents
   */
  async listDocuments(): Promise<Document[]> {
    try {
      await ensureUploadDir();
      const files = await fs.readdir(UPLOAD_DIR);
      const jsonFiles = files.filter(f => f.endsWith('.json'));
      
      const documents: Document[] = [];
      for (const file of jsonFiles) {
        const documentId = file.replace('.json', '');
        const doc = await this.loadDocument(documentId);
        if (doc) {
          documents.push(doc);
        }
      }
      
      return documents;
    } catch (error) {
      console.error('Error listing documents:', error);
      return [];
    }
  }

  /**
   * Delete a document
   */
  async deleteDocument(documentId: string): Promise<boolean> {
    try {
      const docPath = path.join(UPLOAD_DIR, `${documentId}.json`);
      await fs.unlink(docPath);
      return true;
    } catch (error) {
      console.error(`Error deleting document ${documentId}:`, error);
      return false;
    }
  }

  /**
   * Process a local PDF file from the filesystem
   */
  async processLocalPDF(filePath: string): Promise<Document> {
    await ensureLocalPdfsDir();
    
    // Check if file exists
    try {
      await fs.access(filePath);
    } catch {
      throw new Error(`PDF file not found: ${filePath}`);
    }

    // Read file from filesystem
    console.log(`Reading local PDF: ${filePath}`);
    const fileBuffer = await fs.readFile(filePath);
    
    // Extract filename from path
    const filename = path.basename(filePath);
    
    // Parse PDF using existing method
    return await this.parsePDF(fileBuffer, filename);
  }

  /**
   * Scan local PDFs directory and return list of available PDFs
   */
  async scanLocalPDFs(): Promise<Array<{ path: string; name: string; size: number }>> {
    await ensureLocalPdfsDir();
    
    try {
      const files = await fs.readdir(LOCAL_PDFS_DIR);
      const pdfFiles: Array<{ path: string; name: string; size: number }> = [];
      
      for (const file of files) {
        if (file.toLowerCase().endsWith('.pdf')) {
          const filePath = path.join(LOCAL_PDFS_DIR, file);
          const stats = await fs.stat(filePath);
          pdfFiles.push({
            path: filePath,
            name: file,
            size: stats.size,
          });
        }
      }
      
      return pdfFiles;
    } catch (error) {
      console.error('Error scanning local PDFs:', error);
      return [];
    }
  }
}

export const pdfService = new PDFService();
