import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/db.js';
import { adminHeaders, annotatorHeaders, createAnnotation, createDataset, createTask, http, reviewerHeaders } from './helpers.js';

describe('复审提交', (): void => {
  it('按 taskId 查询复审记录时直接返回数组并按最新优先排序', async (): Promise<void> => {
    await createDataset();
    const taskId = await createTask({ status: 'labeled' });
    await prisma.review.createMany({
      data: [
        { id: 'rev-a', taskId, reviewer: 'shenlan', decision: 'reject', comment: '旧复审', createdAt: new Date('2026-01-01T00:00:00.000Z') },
        { id: 'rev-z', taskId, reviewer: 'shenlan', decision: 'approve', comment: '新复审', createdAt: new Date('2026-01-01T00:00:00.000Z') },
      ],
    });

    const response = await http(app).get('/api/reviews').query({ taskId });

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.map((review: { id: string }) => review.id)).toEqual(['rev-z', 'rev-a']);
  });

  it('approve/reject/needs_fix 映射到正确任务状态', async (): Promise<void> => {
    await createDataset();
    const approveTask = await createTask({ id: 'task-approve', status: 'labeled' });
    const rejectTask = await createTask({ id: 'task-reject', status: 'labeled' });
    const fixTask = await createTask({ id: 'task-fix', status: 'labeled' });
    await createAnnotation(approveTask);
    await createAnnotation(rejectTask);
    await createAnnotation(fixTask);

    const approve = await http(app).post('/api/reviews').set(reviewerHeaders).send({ taskId: approveTask, decision: 'approve' });
    const reject = await http(app).post('/api/reviews').set(reviewerHeaders).send({ taskId: rejectTask, decision: 'reject' });
    const needsFix = await http(app).post('/api/reviews').set(reviewerHeaders).send({ taskId: fixTask, decision: 'needs_fix' });

    expect(approve.body.task.status).toBe('reviewed');
    expect(reject.body.task.status).toBe('rejected');
    expect(needsFix.body.task.status).toBe('unlabeled');

    const statuses = await prisma.task.findMany({ orderBy: { id: 'asc' }, select: { id: true, status: true } });
    expect(statuses).toEqual([
      { id: 'task-approve', status: 'reviewed' },
      { id: 'task-fix', status: 'unlabeled' },
      { id: 'task-reject', status: 'rejected' },
    ]);
  });

  it('reviewer 从请求头读取，忽略 body 字段，admin 也可复审', async (): Promise<void> => {
    await createDataset();
    const reviewerTask = await createTask({ id: 'task-reviewer', status: 'labeled' });
    const adminTask = await createTask({ id: 'task-admin-review', status: 'labeled' });
    await createAnnotation(reviewerTask);
    await createAnnotation(adminTask);

    const reviewerResponse = await http(app)
      .post('/api/reviews')
      .set(reviewerHeaders)
      .send({ taskId: reviewerTask, decision: 'approve', comment: '通过', reviewer: 'fake-reviewer' });
    const adminResponse = await http(app)
      .post('/api/reviews')
      .set(adminHeaders)
      .send({ taskId: adminTask, decision: 'reject', comment: '管理员复审' });

    expect(reviewerResponse.status).toBe(201);
    expect(reviewerResponse.body.review.reviewer).toBe('shenlan');
    expect(adminResponse.status).toBe(201);
    expect(adminResponse.body.review.reviewer).toBe('super_admin');
  });

  it('非 labeled 任务返回 400，角色不匹配返回 403，缺少 session 返回 400', async (): Promise<void> => {
    await createDataset();
    const taskId = await createTask({ status: 'unlabeled' });

    const invalidState = await http(app).post('/api/reviews').set(reviewerHeaders).send({ taskId, decision: 'approve' });
    expect(invalidState.status).toBe(400);
    expect(invalidState.body).toEqual({ error: '只能复审 labeled 状态的任务' });

    const forbidden = await http(app).post('/api/reviews').set(annotatorHeaders).send({ taskId, decision: 'approve' });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({ error: 'Forbidden' });

    const missingSession = await http(app).post('/api/reviews').send({ taskId, decision: 'approve' });
    expect(missingSession.status).toBe(400);
    expect(missingSession.body).toEqual({ error: 'Session required' });
  });
});
