import express from 'express';
import { corsMiddleware } from './middleware/cors';
import { errorHandler } from './middleware/errorHandler';
import routes from './routes';
import { env } from './config/env';

// Create Express app
const app = express();

// Middleware
// Increased limit for base64 encoded PDFs (base64 is ~33% larger than binary)
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));
app.use(corsMiddleware);

// Routes
app.use('/', routes);

// Error handling middleware (must be last)
app.use(errorHandler);

// Start server
app.listen(env.PORT, () => {
  console.log(`Server running on port: ${env.PORT}`);
  console.log(`Environment: ${env.NODE_ENV}`);
  console.log(`\nAvailable endpoints:`);
  console.log(`  GET  http://localhost:${env.PORT}/health - Health check`);
  console.log(`  GET  http://localhost:${env.PORT}/api/models - Get available models and methods`);
  console.log(`  POST http://localhost:${env.PORT}/api/generate - Generate text or object (generateText, generateObject)`);
  console.log(`  POST http://localhost:${env.PORT}/api/stream - Stream text or object (streamText, streamObject)`);
});
