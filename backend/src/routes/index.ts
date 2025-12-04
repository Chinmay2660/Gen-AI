import { Router } from 'express';
import apiRoutes from './apiRoutes';
import { healthCheck } from '../controllers/healthController';

const router = Router();

// Health check
router.get('/health', healthCheck);

// API routes
router.use('/api', apiRoutes);

// Root endpoint
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Node.js + TypeScript API Server',
    data: {
      endpoints: {
        health: 'GET /health',
        models: 'GET /api/models',
        generate: 'POST /api/generate',
        stream: 'POST /api/stream',
      },
    },
  });
});

export default router;

