import type { Review } from '@prisma/client';
import { prisma } from '../db.js';
import type { ReviewQuery, SubmitReviewBody } from '../schemas/review.schema.js';
import type { SubmitReviewResult } from '../types/domain.js';
import { reviewTask } from './task-workflow.service.js';

export interface SubmitReviewInput extends SubmitReviewBody {
  reviewer: string;
}

export async function listReviews(query: ReviewQuery): Promise<Review[]> {
  return prisma.review.findMany({
    where: query.taskId === undefined ? undefined : { taskId: query.taskId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
}

export async function submitReview(input: SubmitReviewInput): Promise<SubmitReviewResult> {
  return reviewTask(input);
}
