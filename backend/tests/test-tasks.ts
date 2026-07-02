import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/db.js';
import { createAnnotation, createDataset, createReview, createTask, http } from './helpers.js';

describe('任务查询', (): void => {
  it('列表支持 datasetId、status、keyword 和分页，并返回 latest 快照', async (): Promise<void> => {
    await createDataset('ds-a');
    await createDataset('ds-b');
    const firstTask = await createTask({
      id: 'task-a-1',
      datasetId: 'ds-a',
      status: 'labeled',
      input: '退款路径咨询',
      modelAnswer: '请进入订单详情。',
    });
    await createTask({
      id: 'task-a-2',
      datasetId: 'ds-a',
      status: 'unlabeled',
      input: '物流异常',
      modelAnswer: '等待即可。',
    });
    await createTask({
      id: 'task-b-1',
      datasetId: 'ds-b',
      status: 'labeled',
      input: '发票咨询',
      modelAnswer: '发票管理可修改。',
    });
    await createAnnotation(firstTask, '需要补充退款时效');
    await createReview(firstTask, 'needs_fix', '复审建议补充细节');

    const response = await http(app).get('/api/tasks').query({
      datasetId: 'ds-a',
      status: 'labeled',
      keyword: '退款时效',
      page: 1,
      pageSize: 10,
    });

    expect(response.status).toBe(200);
    expect(response.body.total).toBe(1);
    expect(response.body.tasks).toHaveLength(1);
    expect(response.body.tasks[0].id).toBe('task-a-1');
    expect(response.body.tasks[0].latestAnnotation.comment).toBe('需要补充退款时效');
    expect(response.body.tasks[0].latestReview.comment).toBe('复审建议补充细节');
  });

  it('详情返回历史记录并按 createdAt 和 id 降序计算 latest', async (): Promise<void> => {
    await createDataset();
    const taskId = await createTask({ id: 'task-detail', status: 'labeled' });

    await prisma.annotation.createMany({
      data: [
        { id: 'ann-a', taskId, annotator: 'linzhou', score: 0, comment: '旧标注', createdAt: new Date('2026-01-01T00:00:00.000Z') },
        { id: 'ann-z', taskId, annotator: 'linzhou', score: 1, comment: '新标注', createdAt: new Date('2026-01-01T00:00:00.000Z') },
      ],
    });
    await prisma.review.createMany({
      data: [
        { id: 'rev-a', taskId, reviewer: 'shenlan', decision: 'reject', comment: '旧复审', createdAt: new Date('2026-01-01T00:00:00.000Z') },
        { id: 'rev-z', taskId, reviewer: 'shenlan', decision: 'approve', comment: '新复审', createdAt: new Date('2026-01-01T00:00:00.000Z') },
      ],
    });

    const response = await http(app).get(`/api/tasks/${taskId}`);

    expect(response.status).toBe(200);
    expect(response.body.task.id).toBe(taskId);
    expect(response.body.annotations.map((annotation: { id: string }) => annotation.id)).toEqual(['ann-z', 'ann-a']);
    expect(response.body.reviews.map((review: { id: string }) => review.id)).toEqual(['rev-z', 'rev-a']);
    expect(response.body.latestAnnotation.id).toBe('ann-z');
    expect(response.body.latestReview.id).toBe('rev-z');
  });
});
