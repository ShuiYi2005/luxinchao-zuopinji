import { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../middleware/error-handler.js';
import { requireRole } from '../middleware/role-guard.js';
import { annotationQuerySchema, submitAnnotationSchema } from '../schemas/annotation.schema.js';
import { listAnnotations, submitAnnotation } from '../services/annotation.service.js';

export const annotationRouter = Router();

annotationRouter.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const query = annotationQuerySchema.parse(req.query);
    const annotations = await listAnnotations(query);
    res.json(annotations);
  } catch (error) {
    next(error);
  }
});

annotationRouter.post(
  '/',
  requireRole('annotator', 'admin'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = submitAnnotationSchema.parse(req.body);
      const annotator = req.user?.username;

      if (annotator === undefined) {
        throw new AppError(400, 'Session required');
      }

      const result = await submitAnnotation({ ...body, annotator });
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  },
);
