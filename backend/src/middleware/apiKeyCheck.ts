import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';

export const apiKeyCheck = (req: Request, res: Response, next: NextFunction): void => {
  if (!env.API_KEY) {
    throw new AppError('API_KEY not configured', 500);
  }
  next();
};

