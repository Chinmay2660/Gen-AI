import { Router } from 'express';
import { generateText } from '../controllers/generateController';
import { streamText } from '../controllers/streamController';
import { getModels } from '../controllers/modelsController';
import { uploadPDF, listDocuments, getDocument, deleteDocument, scanLocalPDFs, processLocalPDF } from '../controllers/pdfController';
import { queryRAG } from '../controllers/ragController';
import { createSession, getSession, listSessions, deleteSession } from '../controllers/sessionController';
import { validate } from '../middleware/validator';
import { generateRequestSchema, streamRequestSchema } from '../schemas/validation';
import { apiKeyCheck } from '../middleware/apiKeyCheck';
import { upload } from '../middleware/upload';

const router = Router();

// Get available models and methods
router.get('/models', getModels);

// Generate endpoint (non-streaming)
router.post('/generate', validate(generateRequestSchema), apiKeyCheck, generateText);

// Stream endpoint (streaming)
router.post('/stream', validate(streamRequestSchema), apiKeyCheck, streamText);

// PDF Upload endpoints - Available to all users
router.post('/pdf/upload', apiKeyCheck, upload.single('pdf'), uploadPDF);
router.get('/pdf/documents', apiKeyCheck, listDocuments);
router.get('/pdf/documents/:id', apiKeyCheck, getDocument);
router.delete('/pdf/documents/:id', apiKeyCheck, deleteDocument);

// Local PDF processing endpoints
router.get('/pdf/local/scan', apiKeyCheck, scanLocalPDFs);
router.post('/pdf/local/process', apiKeyCheck, processLocalPDF);

// RAG Query endpoint - Users can query
router.post('/rag/query', apiKeyCheck, queryRAG);

// Session management endpoints
router.post('/sessions', apiKeyCheck, createSession);
router.get('/sessions', apiKeyCheck, listSessions);
router.get('/sessions/:id', apiKeyCheck, getSession);
router.delete('/sessions/:id', apiKeyCheck, deleteSession);

export default router;

