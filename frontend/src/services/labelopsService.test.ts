import { describe, expect, it, vi } from 'vitest';
import { createHttpLabelOpsService, createMockLabelOpsService } from './labelopsService';
import type { LabelOpsApi } from '../api/labelopsApi';

describe('labelopsService mock implementation', () => {
  it('owns task state transitions behind the service boundary', async () => {
    const service = createMockLabelOpsService();
    const firstUnlabeled = service.getAnnotatorQueue()[0];

    const afterAnnotation = await service.submitAnnotation({
      taskId: firstUnlabeled.id,
      annotator: '林舟',
      score: 1,
      comment: '回答准确。'
    });

    expect(afterAnnotation.tasks.find((task) => task.id === firstUnlabeled.id)?.status).toBe('labeled');
    expect(service.getLatestAnnotation(firstUnlabeled.id)).toMatchObject({
      taskId: firstUnlabeled.id,
      score: 1
    });

    const afterReview = await service.submitReview({
      taskId: firstUnlabeled.id,
      reviewer: '沈岚',
      decision: 'needs_fix',
      comment: '需要补充依据。'
    });

    expect(afterReview.tasks.find((task) => task.id === firstUnlabeled.id)?.status).toBe('unlabeled');
  });

  it('exports reviewed JSONL through the service layer', async () => {
    const service = createMockLabelOpsService();
    const dataset = service.getSnapshot().datasets[0];
    const jsonl = await service.buildReviewedJsonl(dataset.id);

    expect(jsonl.length).toBeGreaterThan(0);
    expect(JSON.parse(jsonl.split('\n')[0])).toHaveProperty('reviewDecision');
  });

  it('returns import result together with the refreshed mock snapshot', async () => {
    const service = createMockLabelOpsService({
      datasets: [
        { id: 'ds-1', name: 'Dataset', description: 'Demo', createdAt: '2026-06-29T00:00:00.000Z', taskCount: 0 },
      ],
      tasks: [],
      annotations: [],
      reviews: [],
    });

    const outcome = await service.importTasks({
      datasetId: 'ds-1',
      jsonlText: '{"input":"valid","modelAnswer":"answer"}\nnot-json\n{"modelAnswer":"missing input"}',
    });

    expect(outcome.result.imported).toBe(1);
    expect(outcome.result.errors).toEqual([
      expect.objectContaining({ line: 2 }),
      expect.objectContaining({ line: 3 }),
    ]);
    expect(outcome.snapshot.tasks).toHaveLength(1);
    expect(outcome.snapshot.datasets[0]?.taskCount).toBe(1);
  });
});

describe('labelopsService HTTP implementation', () => {
  it('loads a full snapshot and refreshes it after annotation submit', async () => {
    const api = createFakeApi();
    const service = createHttpLabelOpsService(api);

    const initial = await service.reloadSnapshot();
    expect(initial.datasets).toHaveLength(1);
    expect(initial.tasks[0]?.status).toBe('unlabeled');

    const afterSubmit = await service.submitAnnotation({
      taskId: 'task-1',
      annotator: 'linzhou',
      score: 1,
      comment: 'ok',
    });

    expect(api.createAnnotation).toHaveBeenCalledWith({
      taskId: 'task-1',
      annotator: 'linzhou',
      score: 1,
      comment: 'ok',
    });
    expect(afterSubmit.tasks[0]?.status).toBe('labeled');
  });

  it('delegates reviewed JSONL export to the API', async () => {
    const api = createFakeApi();
    const service = createHttpLabelOpsService(api);

    await expect(service.buildReviewedJsonl('ds-1')).resolves.toBe('{"input":"ok"}');
    expect(api.exportReviewedJsonl).toHaveBeenCalledWith('ds-1');
  });

  it('returns API import result together with the refreshed HTTP snapshot', async () => {
    const api = createFakeApi();
    const service = createHttpLabelOpsService(api);

    const outcome = await service.importTasks({
      datasetId: 'ds-1',
      jsonlText: '{"input":"valid"}\n{}',
    });

    expect(api.importTasks).toHaveBeenCalledWith({
      datasetId: 'ds-1',
      jsonlText: '{"input":"valid"}\n{}',
    });
    expect(outcome.result).toEqual({
      imported: 1,
      errors: [{ line: 2, message: 'missing input' }],
    });
    expect(outcome.snapshot.tasks[0]?.id).toBe('task-1');
  });
});

function createFakeApi(): LabelOpsApi {
  let taskStatus: 'unlabeled' | 'labeled' = 'unlabeled';

  return {
    setCredentials: vi.fn(),
    listDatasets: vi.fn(async () => [
      { id: 'ds-1', name: 'Dataset', description: 'Demo', createdAt: '2026-06-29T00:00:00.000Z', taskCount: 1 },
    ]),
    listTasks: vi.fn(async () => ({
      tasks: [
        {
          id: 'task-1',
          datasetId: 'ds-1',
          input: 'input',
          referenceAnswer: '',
          modelAnswer: 'answer',
          status: taskStatus,
          assignedTo: 'linzhou',
          createdAt: '2026-06-29T00:00:00.000Z',
          updatedAt: '2026-06-29T00:00:00.000Z',
          latestAnnotation: null,
          latestReview: null,
        },
      ],
      total: 1,
      page: 1,
      pageSize: 100,
    })),
    listAnnotations: vi.fn(async () => []),
    listReviews: vi.fn(async () => []),
    createAnnotation: vi.fn(async () => {
      taskStatus = 'labeled';
      return {
        annotation: {
          id: 'ann-1',
          taskId: 'task-1',
          annotator: 'linzhou',
          score: 1 as const,
          comment: 'ok',
          createdAt: '2026-06-29T00:01:00.000Z',
        },
        task: { id: 'task-1', status: 'labeled' as const, updatedAt: '2026-06-29T00:01:00.000Z' },
      };
    }),
    createReview: vi.fn(),
    createDataset: vi.fn(),
    deleteDataset: vi.fn(),
    importTasks: vi.fn(async () => ({ imported: 1, errors: [{ line: 2, message: 'missing input' }] })),
    exportReviewedJsonl: vi.fn(async () => '{"input":"ok"}'),
    getDashboardStats: vi.fn(),
  };
}
