import { prisma } from '../db.js';
import { AppError } from '../middleware/error-handler.js';
import type { SubmitAnnotationResult, SubmitReviewResult } from '../types/domain.js';

export const REVIEW_DECISION_VALUES = ['approve', 'reject', 'needs_fix'] as const;

export type ReviewDecision = (typeof REVIEW_DECISION_VALUES)[number];

export interface AnnotateTaskInput {
  taskId: string;
  annotator: string;
  score: number;
  comment?: string;
}

export interface ReviewTaskInput {
  taskId: string;
  reviewer: string;
  decision: ReviewDecision;
  comment?: string;
}

function statusForDecision(decision: ReviewDecision): string {
  if (decision === 'approve') {
    return 'reviewed';
  }

  if (decision === 'reject') {
    return 'rejected';
  }

  return 'unlabeled';
}

export async function annotateTask(input: AnnotateTaskInput): Promise<SubmitAnnotationResult> {
  return prisma.$transaction(async (tx) => {
    const task = await tx.task.findUnique({
      where: { id: input.taskId },
      select: { id: true, status: true },
    });

    if (task === null) {
      throw new AppError(404, '资源不存在');
    }

    if (task.status !== 'unlabeled') {
      throw new AppError(400, '只能标注 unlabeled 状态的任务');
    }

    const annotation = await tx.annotation.create({
      data: {
        taskId: input.taskId,
        annotator: input.annotator,
        score: input.score,
        comment: input.comment ?? '',
      },
    });

    const updatedTask = await tx.task.update({
      where: { id: input.taskId },
      data: { status: 'labeled' },
      select: { id: true, status: true, updatedAt: true },
    });

    return { annotation, task: updatedTask };
  });
}

export async function reviewTask(input: ReviewTaskInput): Promise<SubmitReviewResult> {
  return prisma.$transaction(async (tx) => {
    const task = await tx.task.findUnique({
      where: { id: input.taskId },
      select: { id: true, status: true },
    });

    if (task === null) {
      throw new AppError(404, '资源不存在');
    }

    if (task.status !== 'labeled') {
      throw new AppError(400, '只能复审 labeled 状态的任务');
    }

    const review = await tx.review.create({
      data: {
        taskId: input.taskId,
        reviewer: input.reviewer,
        decision: input.decision,
        comment: input.comment ?? '',
      },
    });

    const updatedTask = await tx.task.update({
      where: { id: input.taskId },
      data: { status: statusForDecision(input.decision) },
      select: { id: true, status: true, updatedAt: true },
    });

    return { review, task: updatedTask };
  });
}
