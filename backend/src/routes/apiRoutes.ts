import { Router } from 'express';
import { generateText } from '../controllers/generateController';
import { streamText } from '../controllers/streamController';
import { getModels } from '../controllers/modelsController';
import { validate } from '../middleware/validator';
import { generateRequestSchema, streamRequestSchema } from '../schemas/validation';
import { apiKeyCheck } from '../middleware/apiKeyCheck';

const router = Router();

// Get available models and methods
router.get('/models', getModels);

// Generate endpoint (non-streaming)
router.post('/generate', validate(generateRequestSchema), apiKeyCheck, generateText);

// Stream endpoint (streaming)
router.post('/stream', validate(streamRequestSchema), apiKeyCheck, streamText);

export default router;

