import { Request, Response, NextFunction } from 'express';
import { memoryService } from '../services/memoryService';
import { ApiResponse } from '../types';

export const createSession = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { title, documentIds } = req.body;
    const session = await memoryService.createSession(title, documentIds);

    res.status(201).json({
      success: true,
      data: session,
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};

export const getSession = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const session = await memoryService.getSession(id);

    if (!session) {
      res.status(404).json({
        success: false,
        error: 'Session not found',
      } as ApiResponse);
      return;
    }

    res.status(200).json({
      success: true,
      data: session,
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};

export const listSessions = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const sessions = await memoryService.listSessions();

    res.status(200).json({
      success: true,
      data: sessions,
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};

export const deleteSession = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await memoryService.deleteSession(id);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Session not found',
      } as ApiResponse);
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Session deleted successfully',
    } as ApiResponse);
  } catch (error: any) {
    next(error);
  }
};
