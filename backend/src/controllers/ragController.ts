import { Request, Response, NextFunction } from 'express';
import { ragService } from '../services/ragService';
import { ApiResponse } from '../types';
import { RAGRequest } from '../types/rag';

export const queryRAG = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { query, sessionId, documentIds, topK, rerankTopK } = req.body;

    if (!query || typeof query !== 'string') {
      res.status(400).json({
        success: false,
        error: 'Query is required and must be a string',
      } as ApiResponse);
      return;
    }

    const ragRequest: RAGRequest = {
      query,
      sessionId,
      documentIds: Array.isArray(documentIds) ? documentIds : undefined,
      topK: typeof topK === 'number' ? topK : undefined,
      rerankTopK: typeof rerankTopK === 'number' ? rerankTopK : undefined,
    };

    const response = await ragService.processQuery(ragRequest);

    res.status(200).json({
      success: true,
      data: response,
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};
