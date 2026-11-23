import { Request, Response, NextFunction } from 'express';
import { pdfService } from '../services/pdfService';
import { embeddingService } from '../services/embeddingService';
import { ApiResponse } from '../types';

export const uploadPDF = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: 'No PDF file uploaded',
      } as ApiResponse);
      return;
    }

    const fileBuffer = req.file.buffer;
    const filename = req.file.originalname;

    if (!fileBuffer || fileBuffer.length === 0) {
      res.status(400).json({
        success: false,
        error: 'File buffer is empty',
      } as ApiResponse);
      return;
    }

    // Validate file size (50MB limit)
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (fileBuffer.length > maxSize) {
      res.status(400).json({
        success: false,
        error: `File size (${(fileBuffer.length / 1024 / 1024).toFixed(2)}MB) exceeds maximum allowed size of 50MB`,
      } as ApiResponse);
      return;
    }

    console.log('Upload request received:', {
      filename,
      size: fileBuffer.length,
      sizeMB: (fileBuffer.length / 1024 / 1024).toFixed(2),
    });

    // Parse PDF and chunk incrementally (chunks are saved to disk during parsing)
    console.log('Starting PDF parsing with incremental chunking...');
    const document = await pdfService.parsePDF(fileBuffer, filename);
    const totalChunks = document.chunks.length;
    console.log(`PDF parsed: ${totalChunks} chunks created and saved, ${document.totalPages} pages`);

    // Immediately clear fileBuffer to free memory
    (fileBuffer as any) = null;
    
    // Extract chunks reference before clearing (chunks are already saved to disk)
    const chunks = document.chunks;
    
    // Clear chunks from document object to free memory
    document.chunks = [];
    await pdfService.saveDocument(document);
    console.log('Document structure saved (chunks already on disk)');

    // Process embeddings in very small batches to minimize memory usage
    console.log('Generating embeddings in small batches...');
    const BATCH_SIZE = 3; // Process only 3 chunks at a time to minimize memory
    let processedCount = 0;
    
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(chunks.length / BATCH_SIZE);
      
      console.log(`Processing batch ${batchNumber}/${totalBatches} (${batch.length} chunks)`);
      
      // Generate embeddings for this small batch
      const embeddedBatch = await embeddingService.generateEmbeddings(batch);
      
      // Load document, update with new embeddings, save immediately
      const currentDoc = await pdfService.loadDocument(document.id);
      if (!currentDoc) {
        throw new Error('Failed to load document for update');
      }
      
      // Add new embeddings
      currentDoc.chunks.push(...embeddedBatch);
      processedCount += embeddedBatch.length;
      
      // Save immediately after each batch
      await pdfService.saveDocument(currentDoc);
      console.log(`Saved: ${processedCount}/${totalChunks} chunks processed (${((processedCount/totalChunks)*100).toFixed(1)}%)`);
      
      // Clear batch from memory
      (batch as any) = null;
      (embeddedBatch as any) = null;
      
      // Longer delay to allow GC to run
      if (i + BATCH_SIZE < chunks.length) {
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Force GC if available
        if (global.gc) {
          global.gc();
        }
      }
    }

    console.log(`All ${processedCount} chunks processed and saved`);

    // Load final document to get accurate chunk count
    const finalDoc = await pdfService.loadDocument(document.id);
    if (!finalDoc) {
      throw new Error('Failed to load final document');
    }

    res.status(200).json({
      success: true,
      data: {
        documentId: finalDoc.id,
        name: finalDoc.name,
        totalPages: finalDoc.totalPages,
        chunksCount: finalDoc.chunks.length,
        isHRDocument: finalDoc.isHRDocument,
      },
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};

export const listDocuments = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const documents = await pdfService.listDocuments();

    res.status(200).json({
      success: true,
      data: documents.map(doc => ({
        id: doc.id,
        name: doc.name,
        uploadedAt: doc.uploadedAt,
        totalPages: doc.totalPages,
        chunksCount: doc.chunks.length,
        isHRDocument: doc.isHRDocument,
      })),
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};

export const getDocument = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const document = await pdfService.loadDocument(id);

    if (!document) {
      res.status(404).json({
        success: false,
        error: 'Document not found',
      } as ApiResponse);
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        id: document.id,
        name: document.name,
        uploadedAt: document.uploadedAt,
        totalPages: document.totalPages,
        chunksCount: document.chunks.length,
        isHRDocument: document.isHRDocument,
      },
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};

export const deleteDocument = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await pdfService.deleteDocument(id);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Document not found',
      } as ApiResponse);
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Document deleted successfully',
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};

/**
 * Scan for local PDF files
 */
export const scanLocalPDFs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const pdfFiles = await pdfService.scanLocalPDFs();
    
    res.status(200).json({
      success: true,
      data: pdfFiles,
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};

/**
 * Process a local PDF file
 */
export const processLocalPDF = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { filePath } = req.body;

    if (!filePath) {
      res.status(400).json({
        success: false,
        error: 'File path is required',
      } as ApiResponse);
      return;
    }

    console.log(`Processing local PDF: ${filePath}`);

    // Parse PDF first (without embeddings)
    const document = await pdfService.processLocalPDF(filePath);
    const totalChunks = document.chunks.length;
    console.log(`PDF parsed: ${totalChunks} chunks created, ${document.totalPages} pages`);

    // Save document structure first (without embeddings) to free memory
    const chunks = document.chunks;
    document.chunks = []; // Clear chunks array immediately
    await pdfService.saveDocument(document);
    console.log('Document structure saved (without embeddings)');

    // Process embeddings in very small batches to minimize memory usage
    console.log('Generating embeddings in small batches...');
    const BATCH_SIZE = 3; // Process only 3 chunks at a time to minimize memory
    let processedCount = 0;
    
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(chunks.length / BATCH_SIZE);
      
      console.log(`Processing batch ${batchNumber}/${totalBatches} (${batch.length} chunks)`);
      
      // Generate embeddings for this small batch
      const embeddedBatch = await embeddingService.generateEmbeddings(batch);
      
      // Load document fresh from disk, update with new embeddings, save immediately
      const currentDoc = await pdfService.loadDocument(document.id);
      if (!currentDoc) {
        throw new Error('Failed to load document for update');
      }
      
      // Add new embeddings
      currentDoc.chunks.push(...embeddedBatch);
      processedCount += embeddedBatch.length;
      
      // Save immediately after each batch
      await pdfService.saveDocument(currentDoc);
      console.log(`Saved: ${processedCount}/${totalChunks} chunks processed (${((processedCount/totalChunks)*100).toFixed(1)}%)`);
      
      // Aggressively clear memory
      (batch as any) = null;
      (embeddedBatch as any) = null;
      (currentDoc as any) = null;
      
      // Longer delay and force GC between batches
      if (i + BATCH_SIZE < chunks.length) {
        await new Promise(resolve => setTimeout(resolve, 1000)); // 1 second delay
        
        // Force GC if available (enabled with --expose-gc flag)
        if (global.gc) {
          global.gc();
          console.log('Garbage collection forced');
        }
      }
    }

    console.log(`All ${processedCount} chunks processed and saved`);

    // Load final document to get accurate chunk count
    const finalDoc = await pdfService.loadDocument(document.id);
    if (!finalDoc) {
      throw new Error('Failed to load final document');
    }

    res.status(200).json({
      success: true,
      data: {
        documentId: finalDoc.id,
        name: finalDoc.name,
        totalPages: finalDoc.totalPages,
        chunksCount: finalDoc.chunks.length,
        isHRDocument: finalDoc.isHRDocument,
      },
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};
