import { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../middleware/error-handler.js';
import { requireRole } from '../middleware/role-guard.js';
import { reviewQuerySchema, submitReviewSchema } from '../schemas/review.schema.js';
import { listReviews, submitReview } from '../services/review.service.js';

export const reviewRouter = Router();

reviewRouter.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const query = reviewQuerySchema.parse(req.query);
    const reviews = await listReviews(query);
    res.json(reviews);
  } catch (error) {
    next(error);
  }
});

reviewRouter.post(
  '/',
  requireRole('reviewer', 'admin'),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = submitReviewSchema.parse(req.body);
      const reviewer = req.user?.username;

      if (reviewer === undefined) {
        throw new AppError(400, 'Session required');
      }

      const result = await submitReview({ ...body, reviewer });
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  },
);
