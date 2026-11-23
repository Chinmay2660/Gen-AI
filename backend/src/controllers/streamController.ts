import { Request, Response, NextFunction } from 'express';
import { aiService } from '../services/aiService';
import { StreamRequest } from '../types';
import { AppError } from '../errors/AppError';

export const streamText = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { prompt, model, method, schema } = req.body as StreamRequest;

    // Set headers for streaming
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    if (method === 'streamText') {
      const response = await aiService.streamText(prompt, model);

      for await (const chunk of response.textStream) {
        res.write(`data: ${JSON.stringify({ type: 'text', chunk })}\n\n`);
      }

      // Send final response
      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          text: response.text,
          usage: response.usage,
        })}\n\n`
      );
      res.end();
    } else if (method === 'streamObject') {
      // If no schema provided, fall back to text streaming for natural responses
      if (!schema) {
        const response = await aiService.streamText(prompt, model);

        for await (const chunk of response.textStream) {
          res.write(`data: ${JSON.stringify({ type: 'text', chunk })}\n\n`);
        }

        // Send final response
        res.write(
          `data: ${JSON.stringify({
            type: 'done',
            text: response.text,
            usage: response.usage,
          })}\n\n`
        );
        res.end();
      } else {
        const response = await aiService.streamObject(prompt, model, schema);

        for await (const chunk of response.partialObjectStream) {
          res.write(`data: ${JSON.stringify({ type: 'partial', chunk })}\n\n`);
        }

        // Send final response
        res.write(
          `data: ${JSON.stringify({
            type: 'done',
            object: response.object,
            usage: response.usage,
          })}\n\n`
        );
        res.end();
      }
    } else {
      throw new AppError('Invalid method', 400);
    }
  } catch (error) {
    // Send error through stream
    if (!res.headersSent) {
      res.write(`data: ${JSON.stringify({ type: 'error', error: (error as Error).message })}\n\n`);
      res.end();
    } else {
      next(error);
    }
  }
};

