import { Request, Response } from 'express';
import { AVAILABLE_MODELS, GENERATION_METHODS } from '../config/constants';

export const getModels = (req: Request, res: Response): void => {
  res.json({
    success: true,
    data: {
      models: AVAILABLE_MODELS,
      methods: GENERATION_METHODS.ALL,
    },
  });
};

