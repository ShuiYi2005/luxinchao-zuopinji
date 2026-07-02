import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireRole } from '../middleware/role-guard.js';
import { datasetQuerySchema } from '../schemas/review.schema.js';
import { exportReviewedJsonl } from '../services/export.service.js';

export const exportRouter = Router();

exportRouter.get(
  '/reviewed-jsonl',
  requireRole('admin'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = datasetQuerySchema.parse(req.query);
      const jsonl = await exportReviewedJsonl(query.datasetId);

      res.setHeader('Content-Type', 'application/x-ndjson');
      res.setHeader('Content-Disposition', `attachment; filename="labelops-${query.datasetId}-reviewed.jsonl"`);
      res.status(200).send(jsonl);
    } catch (error) {
      next(error);
    }
  },
);
