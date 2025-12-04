import { z } from 'zod';

export type Model = typeof import('../config/constants').AVAILABLE_MODELS[number];

export type GenerateMethod = typeof import('../config/constants').GENERATION_METHODS.GENERATE[number];
export type StreamMethod = typeof import('../config/constants').GENERATION_METHODS.STREAM[number];
export type AllMethods = typeof import('../config/constants').GENERATION_METHODS.ALL[number];

export interface GenerateRequest {
  prompt: string;
  model: Model;
  method: GenerateMethod;
  schema?: z.ZodObject<any> | Record<string, any>;
}

export interface StreamRequest {
  prompt: string;
  model: Model;
  method: StreamMethod;
  schema?: z.ZodObject<any> | Record<string, any>;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface GenerateTextResponse {
  method: 'generateText';
  model: Model;
  text: string;
  usage?: any;
  finishReason?: string;
}

export interface GenerateObjectResponse {
  method: 'generateObject';
  model: Model;
  object: any;
  usage?: any;
  finishReason?: string;
}

export interface StreamChunk {
  type: 'text' | 'partial' | 'done' | 'error';
  chunk?: string;
  text?: string;
  object?: any;
  usage?: any;
  error?: string;
}

