import { z } from 'zod';

export const submitAnnotationSchema = z.object({
  taskId: z.string().trim().min(1),
  score: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  comment: z.string().default(''),
});

export const annotationQuerySchema = z.object({
  taskId: z.string().trim().min(1).optional(),
});

export type SubmitAnnotationBody = z.infer<typeof submitAnnotationSchema>;
export type AnnotationQuery = z.infer<typeof annotationQuerySchema>;
