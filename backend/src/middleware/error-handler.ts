import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  public constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

interface ErrorBody {
  error: string;
  details?: unknown;
}

function buildErrorBody(message: string, details?: unknown): ErrorBody {
  if (details === undefined) {
    return { error: message };
  }

  return { error: message, details };
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next): void => {
  if (error instanceof AppError) {
    res.status(error.statusCode).json(buildErrorBody(error.message, error.details));
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json(buildErrorBody('参数校验失败', error.flatten()));
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') {
      res.status(404).json(buildErrorBody('资源不存在'));
      return;
    }

    console.error('Prisma error:', error);
    res.status(500).json(buildErrorBody('Internal server error'));
    return;
  }

  console.error('Unhandled error:', error);
  res.status(500).json(buildErrorBody('Internal server error'));
};
