import type { Annotation } from '@prisma/client';
import { prisma } from '../db.js';
import type { AnnotationQuery, SubmitAnnotationBody } from '../schemas/annotation.schema.js';
import type { SubmitAnnotationResult } from '../types/domain.js';
import { annotateTask } from './task-workflow.service.js';

export interface SubmitAnnotationInput extends SubmitAnnotationBody {
  annotator: string;
}

export async function listAnnotations(query: AnnotationQuery): Promise<Annotation[]> {
  return prisma.annotation.findMany({
    where: query.taskId === undefined ? undefined : { taskId: query.taskId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
}

export async function submitAnnotation(input: SubmitAnnotationInput): Promise<SubmitAnnotationResult> {
  return annotateTask(input);
}
