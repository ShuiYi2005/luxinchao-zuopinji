import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/db.js';
import { adminHeaders, annotatorHeaders, createDataset, createTask, http } from './helpers.js';

describe('质检统计与导出', (): void => {
  it('stats 按契约计算状态、分数、通过率和驳回率', async (): Promise<void> => {
    await createDataset();
    const reviewedTask = await createTask({ id: 'task-reviewed', status: 'reviewed' });
    const rejectedTask = await createTask({ id: 'task-rejected', status: 'rejected' });
    await createTask({ id: 'task-labeled', status: 'labeled' });
    await createTask({ id: 'task-unlabeled', status: 'unlabeled' });
    await prisma.annotation.createMany({
      data: [
        { taskId: reviewedTask, annotator: 'linzhou', score: 1, comment: '好' },
        { taskId: rejectedTask, annotator: 'linzhou', score: -1, comment: '差' },
      ],
    });
    await prisma.review.createMany({
      data: [
        { taskId: reviewedTask, reviewer: 'shenlan', decision: 'approve', comment: '通过' },
        { taskId: rejectedTask, reviewer: 'shenlan', decision: 'reject', comment: '驳回' },
        { taskId: rejectedTask, reviewer: 'shenlan', decision: 'needs_fix', comment: '退回' },
      ],
    });

    const response = await http(app).get('/api/stats/dashboard').query({ datasetId: 'ds-test' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      totalTasks: 4,
      statusCounts: { unlabeled: 1, labeled: 1, reviewed: 1, rejected: 1 },
      averageScore: 0,
      passRate: 33.33,
      rejectRate: 33.33,
      scoreCounts: { '-1': 1, '0': 0, '1': 1 },
      annotatorCounts: { linzhou: 2 },
    });
  });

  it('导出仅包含 reviewed 任务，使用 latest 标注与复审，并设置下载头', async (): Promise<void> => {
    await createDataset();
    const reviewedTask = await createTask({
      id: 'task-reviewed',
      status: 'reviewed',
      input: '导出输入',
      referenceAnswer: '参考',
      modelAnswer: '模型',
    });
    await createTask({ id: 'task-rejected', status: 'rejected', input: '不应导出' });
    await prisma.annotation.createMany({
      data: [
        { id: 'ann-a', taskId: reviewedTask, annotator: 'linzhou', score: 0, comment: '旧标注', createdAt: new Date('2026-01-01T00:00:00.000Z') },
        { id: 'ann-z', taskId: reviewedTask, annotator: 'linzhou', score: 1, comment: '新标注', createdAt: new Date('2026-01-01T00:00:00.000Z') },
      ],
    });
    await prisma.review.createMany({
      data: [
        { id: 'rev-a', taskId: reviewedTask, reviewer: 'shenlan', decision: 'needs_fix', comment: '旧复审', createdAt: new Date('2026-01-01T00:00:00.000Z') },
        { id: 'rev-z', taskId: reviewedTask, reviewer: 'shenlan', decision: 'approve', comment: '新复审', createdAt: new Date('2026-01-01T00:00:00.000Z') },
      ],
    });

    const response = await http(app)
      .get('/api/exports/reviewed-jsonl')
      .set(adminHeaders)
      .query({ datasetId: 'ds-test' });

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/x-ndjson');
    expect(response.headers['content-disposition']).toBe('attachment; filename="labelops-ds-test-reviewed.jsonl"');
    expect(response.text.trim().split('\n').map((line) => JSON.parse(line))).toEqual([
      {
        input: '导出输入',
        referenceAnswer: '参考',
        modelAnswer: '模型',
        score: 1,
        annotationComment: '新标注',
        reviewDecision: 'approve',
        reviewComment: '新复审',
      },
    ]);
  });

  it('导出 admin only，且无 reviewed 数据时返回空字符串', async (): Promise<void> => {
    await createDataset();
    await createTask({ status: 'rejected' });

    const forbidden = await http(app)
      .get('/api/exports/reviewed-jsonl')
      .set(annotatorHeaders)
      .query({ datasetId: 'ds-test' });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({ error: 'Forbidden' });

    const empty = await http(app)
      .get('/api/exports/reviewed-jsonl')
      .set(adminHeaders)
      .query({ datasetId: 'ds-test' });
    expect(empty.status).toBe(200);
    expect(empty.text).toBe('');
  });
});
