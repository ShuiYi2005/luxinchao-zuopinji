import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/db.js';
import { adminHeaders, annotatorHeaders, createDataset, createTask, http, reviewerHeaders } from './helpers.js';

describe('标注提交', (): void => {
  it('annotator 从请求头读取，忽略 body 字段，并把 unlabeled 任务改为 labeled', async (): Promise<void> => {
    await createDataset();
    const taskId = await createTask({ status: 'unlabeled' });

    const response = await http(app)
      .post('/api/annotations')
      .set(annotatorHeaders)
      .send({ taskId, score: 1, comment: '可通过', annotator: 'fake-user' });

    expect(response.status).toBe(201);
    expect(response.body.annotation.annotator).toBe('linzhou');
    expect(response.body.annotation.comment).toBe('可通过');
    expect(response.body.task).toMatchObject({ id: taskId, status: 'labeled' });

    const task = await prisma.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(task.status).toBe('labeled');
  });

  it('admin 也可以提交标注，操作者仍来自 X-Username', async (): Promise<void> => {
    await createDataset();
    const taskId = await createTask({ status: 'unlabeled' });

    const response = await http(app)
      .post('/api/annotations')
      .set(adminHeaders)
      .send({ taskId, score: 0, comment: '管理员代标' });

    expect(response.status).toBe(201);
    expect(response.body.annotation.annotator).toBe('super_admin');
  });

  it('非 unlabeled 任务返回 400', async (): Promise<void> => {
    await createDataset();
    const taskId = await createTask({ status: 'labeled' });

    const response = await http(app)
      .post('/api/annotations')
      .set(annotatorHeaders)
      .send({ taskId, score: 1, comment: '重复标注' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: '只能标注 unlabeled 状态的任务' });
  });

  it('角色不匹配返回 403，缺少 session 返回 400', async (): Promise<void> => {
    await createDataset();
    const taskId = await createTask();

    const forbidden = await http(app)
      .post('/api/annotations')
      .set(reviewerHeaders)
      .send({ taskId, score: 1 });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({ error: 'Forbidden' });

    const missingSession = await http(app).post('/api/annotations').send({ taskId, score: 1 });
    expect(missingSession.status).toBe(400);
    expect(missingSession.body).toEqual({ error: 'Session required' });
  });
});
