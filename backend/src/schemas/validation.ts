import { z } from 'zod';
import { AVAILABLE_MODELS, GENERATION_METHODS } from '../config/constants';

// Base request schema
const baseRequestSchema = z.object({
  prompt: z.string().min(1, 'Prompt is required and cannot be empty'),
  model: z.enum([...AVAILABLE_MODELS] as [string, ...string[]], {
    errorMap: () => ({ message: `Invalid model. Available: ${AVAILABLE_MODELS.join(', ')}` })
  }),
});

// Generate request schema
export const generateRequestSchema = baseRequestSchema.extend({
  method: z.enum([...GENERATION_METHODS.GENERATE] as [string, ...string[]], {
    errorMap: () => ({ message: 'Method must be either "generateText" or "generateObject"' })
  }),
  schema: z.any().optional(),
});

// Stream request schema
export const streamRequestSchema = baseRequestSchema.extend({
  method: z.enum([...GENERATION_METHODS.STREAM] as [string, ...string[]], {
    errorMap: () => ({ message: 'Method must be either "streamText" or "streamObject"' })
  }),
  schema: z.any().optional(),
});

// Default recipe schema for object generation
export const defaultRecipeSchema = z.object({
  tools: z.array(z.string()).optional(),
  steps: z.array(z.string()).optional(),
  ingredients: z.array(z.string()).optional(),
  equipment: z.array(z.string()).optional(),
  tips: z.array(z.string()).optional(),
  notes: z.array(z.string()).optional(),
  warnings: z.array(z.string()).optional(),
});

