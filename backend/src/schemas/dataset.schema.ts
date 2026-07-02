import { z } from 'zod';

export const createDatasetSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional().default(''),
});

export type CreateDatasetInput = z.infer<typeof createDatasetSchema>;
