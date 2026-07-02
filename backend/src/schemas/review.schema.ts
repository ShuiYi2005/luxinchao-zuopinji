import { z } from 'zod';

export const submitReviewSchema = z.object({
  taskId: z.string().trim().min(1),
  decision: z.enum(['approve', 'reject', 'needs_fix']),
  comment: z.string().default(''),
});

export const reviewQuerySchema = z.object({
  taskId: z.string().trim().min(1).optional(),
});

export const datasetQuerySchema = z.object({
  datasetId: z.string().trim().min(1),
});

export type SubmitReviewBody = z.infer<typeof submitReviewSchema>;
export type ReviewQuery = z.infer<typeof reviewQuerySchema>;
export type DatasetQuery = z.infer<typeof datasetQuerySchema>;
