import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/db.js';
import { adminHeaders, createDataset, http } from './helpers.js';

describe('JSONL 导入', (): void => {
  it('合法 JSONL 全部成功时返回 201 并创建 unlabeled 任务', async (): Promise<void> => {
    await createDataset();

    const response = await http(app)
      .post('/api/tasks/import-jsonl')
      .set(adminHeaders)
      .send({
        datasetId: 'ds-test',
        jsonlText: [
          JSON.stringify({ input: '第一条', referenceAnswer: '参考 A', modelAnswer: '模型 A' }),
          JSON.stringify({ input: '第二条' }),
        ].join('\n'),
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ imported: 2 });

    const tasks = await prisma.task.findMany({ orderBy: { input: 'asc' } });
    expect(tasks).toHaveLength(2);
    expect(tasks.every((task) => task.status === 'unlabeled')).toBe(true);
    expect(tasks[1]?.referenceAnswer).toBe('');
  });

  it('部分行无效时返回 200、成功数量和精确行号错误', async (): Promise<void> => {
    await createDataset();

    const response = await http(app)
      .post('/api/tasks/import-jsonl')
      .set(adminHeaders)
      .send({
        datasetId: 'ds-test',
        jsonlText: ['not-json', JSON.stringify({ input: '有效行' }), JSON.stringify({ modelAnswer: '缺 input' })].join('\n'),
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      imported: 1,
      errors: [
        { line: 1, message: '第 1 行不是合法 JSON' },
        { line: 3, message: '第 3 行缺少 input 字段' },
      ],
    });
  });

  it('全部行无效时返回 400 和 errors details', async (): Promise<void> => {
    await createDataset();

    const response = await http(app)
      .post('/api/tasks/import-jsonl')
      .set(adminHeaders)
      .send({
        datasetId: 'ds-test',
        jsonlText: ['not-json', JSON.stringify({ input: '   ' })].join('\n'),
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('导入失败，全部行均无效');
    expect(response.body.details).toEqual({
      totalLines: 2,
      errors: [
        { line: 1, message: '第 1 行不是合法 JSON' },
        { line: 2, message: '第 2 行缺少 input 字段' },
      ],
    });
  });

  it('内容为空时返回 400', async (): Promise<void> => {
    await createDataset();

    const response = await http(app)
      .post('/api/tasks/import-jsonl')
      .set(adminHeaders)
      .send({ datasetId: 'ds-test', jsonlText: ' \n \t ' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: '导入内容为空' });
  });

  it('datasetId 不存在时返回 404', async (): Promise<void> => {
    const response = await http(app)
      .post('/api/tasks/import-jsonl')
      .set(adminHeaders)
      .send({ datasetId: 'missing', jsonlText: JSON.stringify({ input: '有效' }) });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: '数据集不存在' });
  });
});
