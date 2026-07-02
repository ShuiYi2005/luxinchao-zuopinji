import { describe, expect, it } from 'vitest';
import { createMockLabelOpsService } from './services/labelopsService';
import type { Annotation, Dataset, Review, Task } from './types/domain';

const datasets: Dataset[] = [
  {
    id: 'ds-1',
    name: '客服回答评测集',
    description: '面向客服问答的 AI 回复质量评估',
    createdAt: '2026-06-01',
    taskCount: 3
  }
];

const tasks: Task[] = [
  {
    id: 'task-1',
    datasetId: 'ds-1',
    input: '用户询问如何申请退款。',
    referenceAnswer: '说明退款入口和时效。',
    modelAnswer: '请在订单详情中申请退款。',
    status: 'unlabeled',
    assignedTo: '林舟',
    createdAt: '2026-06-11',
    updatedAt: '2026-06-11'
  },
  {
    id: 'task-2',
    datasetId: 'ds-1',
    input: '用户要求修改发票抬头。',
    referenceAnswer: '',
    modelAnswer: '可以在发票管理中修改。',
    status: 'labeled',
    assignedTo: '周宁',
    createdAt: '2026-06-12',
    updatedAt: '2026-06-12'
  },
  {
    id: 'task-3',
    datasetId: 'ds-1',
    input: '用户咨询会员权益。',
    referenceAnswer: '解释会员权益列表。',
    modelAnswer: '会员可享受专属折扣。',
    status: 'reviewed',
    assignedTo: '陈澈',
    createdAt: '2026-06-13',
    updatedAt: '2026-06-13'
  }
];

const annotations: Annotation[] = [
  {
    id: 'ann-2',
    taskId: 'task-2',
    annotator: '周宁',
    score: 0,
    comment: '回答可用但缺少路径细节。',
    createdAt: '2026-06-12T10:00:00.000Z'
  },
  {
    id: 'ann-3',
    taskId: 'task-3',
    annotator: '陈澈',
    score: 1,
    comment: '回答准确。',
    createdAt: '2026-06-13T10:00:00.000Z'
  }
];

const reviews: Review[] = [
  {
    id: 'rev-3',
    taskId: 'task-3',
    reviewer: '沈岚',
    decision: 'approve',
    comment: '通过。',
    createdAt: '2026-06-13T11:00:00.000Z'
  }
];

function createSeededService() {
  return createMockLabelOpsService({ datasets, tasks, annotations, reviews });
}

describe('labelops service state transitions', () => {
  it('marks an unlabeled task as labeled when an annotator submits a score', async () => {
    const service = createSeededService();
    const snapshot = await service.submitAnnotation({
      taskId: 'task-1',
      annotator: '林舟',
      score: -1,
      comment: '答非所问。'
    });

    expect(snapshot.tasks.find((task) => task.id === 'task-1')?.status).toBe('labeled');
    expect(service.getLatestAnnotation('task-1')).toMatchObject({
      taskId: 'task-1',
      annotator: '林舟',
      score: -1,
      comment: '答非所问。'
    });
  });

  it('applies reviewer decisions to task status', async () => {
    const approved = await createSeededService().submitReview({
      taskId: 'task-2',
      reviewer: '沈岚',
      decision: 'approve',
      comment: '符合标准。'
    });
    const rejected = await createSeededService().submitReview({
      taskId: 'task-2',
      reviewer: '沈岚',
      decision: 'reject',
      comment: '事实错误。'
    });
    const needsFix = await createSeededService().submitReview({
      taskId: 'task-2',
      reviewer: '沈岚',
      decision: 'needs_fix',
      comment: '需要补充操作步骤。'
    });

    expect(approved.tasks.find((task) => task.id === 'task-2')?.status).toBe('reviewed');
    expect(rejected.tasks.find((task) => task.id === 'task-2')?.status).toBe('rejected');
    expect(needsFix.tasks.find((task) => task.id === 'task-2')?.status).toBe('unlabeled');
  });

  it('calculates live platform statistics from current service state', () => {
    const stats = createSeededService().getStats();

    expect(stats.totalTasks).toBe(3);
    expect(stats.statusCounts).toEqual({
      unlabeled: 1,
      labeled: 1,
      reviewed: 1,
      rejected: 0
    });
    expect(stats.averageScore).toBe(0.5);
    expect(stats.passRate).toBe(100);
    expect(stats.rejectRate).toBe(0);
  });

  it('exports reviewed rows as JSONL with annotation and review fields', async () => {
    const jsonl = await createSeededService().buildReviewedJsonl(datasets[0].id);
    const rows = jsonl.split('\n').map((row) => JSON.parse(row));

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      input: '用户咨询会员权益。',
      referenceAnswer: '解释会员权益列表。',
      modelAnswer: '会员可享受专属折扣。',
      score: 1,
      annotationComment: '回答准确。',
      reviewDecision: 'approve',
      reviewComment: '通过。'
    });
  });
});
