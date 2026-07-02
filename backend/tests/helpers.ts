import type { Express } from 'express';
import request from 'supertest';
import { prisma } from '../src/db.js';

export const adminHeaders = {
  'X-User-Role': 'admin',
  'X-Username': 'super_admin',
};

export const annotatorHeaders = {
  'X-User-Role': 'annotator',
  'X-Username': 'linzhou',
};

export const reviewerHeaders = {
  'X-User-Role': 'reviewer',
  'X-Username': 'shenlan',
};

export function http(app: Express): request.SuperTest<request.Test> {
  return request(app);
}

export async function createDataset(id: string = 'ds-test'): Promise<void> {
  await prisma.dataset.create({
    data: {
      id,
      name: `Dataset ${id}`,
      description: 'Test dataset',
    },
  });
}

export interface TestTaskInput {
  id?: string;
  datasetId?: string;
  input?: string;
  referenceAnswer?: string;
  modelAnswer?: string;
  status?: string;
  assignedTo?: string;
}

export async function createTask(input: TestTaskInput = {}): Promise<string> {
  const taskId = input.id ?? `task-${crypto.randomUUID()}`;
  await prisma.task.create({
    data: {
      id: taskId,
      datasetId: input.datasetId ?? 'ds-test',
      input: input.input ?? '用户询问退款入口在哪里。',
      referenceAnswer: input.referenceAnswer ?? '说明退款入口。',
      modelAnswer: input.modelAnswer ?? '可在订单详情申请退款。',
      status: input.status ?? 'unlabeled',
      assignedTo: input.assignedTo ?? 'linzhou',
    },
  });
  return taskId;
}

export async function createAnnotation(taskId: string, comment: string = '标注备注'): Promise<void> {
  await prisma.annotation.create({
    data: {
      taskId,
      annotator: 'linzhou',
      score: 1,
      comment,
    },
  });
}

export async function createReview(
  taskId: string,
  decision: string = 'approve',
  comment: string = '复审备注',
): Promise<void> {
  await prisma.review.create({
    data: {
      taskId,
      reviewer: 'shenlan',
      decision,
      comment,
    },
  });
}
