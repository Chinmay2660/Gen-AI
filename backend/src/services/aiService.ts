import { generateText, streamText, streamObject, generateObject } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import { z } from 'zod';
import { Model, GenerateMethod, StreamMethod } from '../types';
import { env } from '../config/env';
import { defaultRecipeSchema } from '../schemas/validation';

class AIService {
  private openai;

  constructor() {
    if (!env.API_KEY) {
      throw new Error('API_KEY is required to initialize AIService');
    }
    this.openai = createOpenAI({
      apiKey: env.API_KEY,
    });
  }

  private getModel(model: Model) {
    return this.openai(model) as any;
  }

  private parseSchema(schema?: z.ZodObject<any> | Record<string, any>): z.ZodObject<any> {
    if (!schema) {
      return defaultRecipeSchema;
    }

    // If it's already a Zod schema, return it
    if (schema instanceof z.ZodObject) {
      return schema;
    }

    // If it's a plain object, try to convert it to Zod schema
    // For simplicity, we'll use the default recipe schema
    // In production, you'd want a more robust schema parser
    return defaultRecipeSchema;
  }

  async generateText(prompt: string, model: Model): Promise<{
    method: 'generateText';
    model: Model;
    text: string;
    usage?: any;
    finishReason?: string;
  }> {
    const response = await generateText({
      model: this.getModel(model),
      prompt,
    });

    return {
      method: 'generateText' as const,
      model,
      text: response.text,
      usage: response.usage,
      finishReason: response.finishReason,
    };
  }

  async generateObject(prompt: string, model: Model, schema?: z.ZodObject<any> | Record<string, any>): Promise<{
    method: 'generateObject';
    model: Model;
    object: any;
    usage?: any;
    finishReason?: string;
  }> {
    const parsedSchema = this.parseSchema(schema);

    const response = await generateObject({
      model: this.getModel(model),
      prompt,
      schema: parsedSchema,
    });

    return {
      method: 'generateObject' as const,
      model,
      object: response.object,
      usage: response.usage,
      finishReason: response.finishReason,
    };
  }

  async streamText(prompt: string, model: Model): Promise<any> {
    const response = await streamText({
      model: this.getModel(model),
      prompt,
    });

    return response;
  }

  async streamObject(prompt: string, model: Model, schema?: z.ZodObject<any> | Record<string, any>): Promise<any> {
    const parsedSchema = this.parseSchema(schema);

    const response = await streamObject({
      model: this.getModel(model),
      prompt,
      schema: parsedSchema,
    });

    return response;
  }
}

// Singleton instance
export const aiService = new AIService();

