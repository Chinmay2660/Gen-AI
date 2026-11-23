import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

export const env = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 8000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  API_KEY: process.env.API_KEY || '',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  ADMIN_KEY: process.env.ADMIN_KEY || 'admin123', // Simple admin key for now
} as const;

// Validate required environment variables
if (!env.API_KEY && env.NODE_ENV === 'production') {
  console.warn('Warning: API_KEY is not set. AI features will not work.');
}

