import { z } from 'zod';

export const TASK_STATUS_VALUES = ['unlabeled', 'labeled', 'reviewed', 'rejected'] as const;

export const taskQuerySchema = z.object({
  datasetId: z.string().trim().min(1).optional(),
  status: z.enum(TASK_STATUS_VALUES).optional(),
  keyword: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const importJsonlSchema = z.object({
  datasetId: z.string().trim().min(1),
  jsonlText: z.string(),
});

export type TaskStatus = (typeof TASK_STATUS_VALUES)[number];
export type TaskQuery = z.infer<typeof taskQuerySchema>;
export type ImportJsonlInput = z.infer<typeof importJsonlSchema>;
