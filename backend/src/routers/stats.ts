import { Router, type NextFunction, type Request, type Response } from 'express';
import { datasetQuerySchema } from '../schemas/review.schema.js';
import { getDashboardStats } from '../services/stats.service.js';

export const statsRouter = Router();

statsRouter.get('/dashboard', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const query = datasetQuerySchema.parse(req.query);
    const stats = await getDashboardStats(query.datasetId);
    res.json(stats);
  } catch (error) {
    next(error);
  }
});
