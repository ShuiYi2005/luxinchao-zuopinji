import { describe, expect, it, vi } from 'vitest';
import { createHttpLabelOpsApi } from './labelopsApi';

describe('httpLabelOpsApi', () => {
  it('maps backend task pagination and sends role headers for writes', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);

      if (url === 'http://api/tasks?page=1&pageSize=20') {
        return jsonResponse({
          tasks: [
            {
              id: 'task-1',
              datasetId: 'ds-1',
              input: 'input',
              referenceAnswer: '',
              modelAnswer: 'answer',
              status: 'unlabeled',
              assignedTo: 'linzhou',
              createdAt: '2026-06-29T00:00:00.000Z',
              updatedAt: '2026-06-29T00:00:00.000Z',
              latestAnnotation: null,
              latestReview: null,
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
        });
      }

      if (url === 'http://api/annotations') {
        expect(init?.method).toBe('POST');
        expect((init?.headers as Record<string, string>)['X-User-Role']).toBe('annotator');
        expect((init?.headers as Record<string, string>)['X-Username']).toBe('linzhou');
        expect(JSON.parse(String(init?.body))).toMatchObject({ taskId: 'task-1', score: 1 });
        return jsonResponse({
          annotation: {
            id: 'ann-1',
            taskId: 'task-1',
            annotator: 'linzhou',
            score: 1,
            comment: 'ok',
            createdAt: '2026-06-29T00:01:00.000Z',
          },
          task: {
            id: 'task-1',
            status: 'labeled',
            updatedAt: '2026-06-29T00:01:00.000Z',
          },
        });
      }

      throw new Error(`Unexpected request: ${url}`);
    });

    const api = createHttpLabelOpsApi({ baseUrl: 'http://api', fetchImpl: fetchMock });
    api.setCredentials({ role: 'annotator', username: 'linzhou' });

    const tasks = await api.listTasks({ page: 1, pageSize: 20 });
    const result = await api.createAnnotation({ taskId: 'task-1', annotator: 'body-user', score: 1, comment: 'ok' });

    expect(tasks.tasks).toHaveLength(1);
    expect(tasks.total).toBe(1);
    expect(result.task.status).toBe('labeled');
  });
});

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
