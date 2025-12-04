import { Request, Response, NextFunction } from 'express';
import { aiService } from '../services/aiService';
import { GenerateRequest } from '../types';
import { AppError } from '../errors/AppError';

export const generateText = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { prompt, model, method } = req.body as GenerateRequest;

    if (method === 'generateText') {
      const result = await aiService.generateText(prompt, model);
      res.json({
        success: true,
        data: result,
      });
    } else if (method === 'generateObject') {
      const { schema } = req.body;
      const result = await aiService.generateObject(prompt, model, schema);
      res.json({
        success: true,
        data: result,
      });
    } else {
      throw new AppError('Invalid method', 400);
    }
  } catch (error) {
    next(error);
  }
};

