import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';

export const adminCheck = (req: Request, res: Response, next: NextFunction): void => {
  const adminKey = req.headers['x-admin-key'] || req.body.adminKey;
  
  if (!adminKey || adminKey !== env.ADMIN_KEY) {
    throw new AppError('Admin access required. Invalid or missing admin key.', 403);
  }
  
  next();
};
