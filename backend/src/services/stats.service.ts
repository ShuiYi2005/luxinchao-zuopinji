import { prisma } from '../db.js';
import { AppError } from '../middleware/error-handler.js';
import type { PlatformStats } from '../types/domain.js';

type TaskStatus = 'unlabeled' | 'labeled' | 'reviewed' | 'rejected';
type ScoreKey = '-1' | '0' | '1';

const TASK_STATUSES: TaskStatus[] = ['unlabeled', 'labeled', 'reviewed', 'rejected'];
const SCORE_KEYS: ScoreKey[] = ['-1', '0', '1'];

function roundToTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function ensureDatasetExists(datasetId: string): Promise<void> {
  const dataset = await prisma.dataset.findUnique({
    where: { id: datasetId },
    select: { id: true },
  });

  if (dataset === null) {
    throw new AppError(404, '数据集不存在');
  }
}

export async function getDashboardStats(datasetId: string): Promise<PlatformStats> {
  await ensureDatasetExists(datasetId);

  const [
    totalTasks,
    statusGroups,
    scoreAggregate,
    scoreGroups,
    annotatorGroups,
    reviewGroups,
  ] = await Promise.all([
    prisma.task.count({ where: { datasetId } }),
    prisma.task.groupBy({
      by: ['status'],
      where: { datasetId },
      _count: { _all: true },
    }),
    prisma.annotation.aggregate({
      where: { task: { datasetId } },
      _sum: { score: true },
      _count: { _all: true },
    }),
    prisma.annotation.groupBy({
      by: ['score'],
      where: { task: { datasetId } },
      _count: { _all: true },
    }),
    prisma.annotation.groupBy({
      by: ['annotator'],
      where: { task: { datasetId } },
      _count: { _all: true },
    }),
    prisma.review.groupBy({
      by: ['decision'],
      where: { task: { datasetId } },
      _count: { _all: true },
    }),
  ]);

  const statusCounts: Record<TaskStatus, number> = {
    unlabeled: 0,
    labeled: 0,
    reviewed: 0,
    rejected: 0,
  };

  for (const group of statusGroups) {
    if (TASK_STATUSES.includes(group.status as TaskStatus)) {
      statusCounts[group.status as TaskStatus] = group._count._all;
    }
  }

  const annotationCount = scoreAggregate._count._all;
  const scoreSum = scoreAggregate._sum.score ?? 0;
  const averageScore = annotationCount === 0 ? 0 : roundToTwo(scoreSum / annotationCount);

  const scoreCounts: Record<ScoreKey, number> = {
    '-1': 0,
    '0': 0,
    '1': 0,
  };

  for (const group of scoreGroups) {
    const key = String(group.score) as ScoreKey;
    if (SCORE_KEYS.includes(key)) {
      scoreCounts[key] = group._count._all;
    }
  }

  const annotatorCounts: Record<string, number> = {};
  for (const group of annotatorGroups) {
    annotatorCounts[group.annotator] = group._count._all;
  }

  const reviewCounts = new Map<string, number>();
  for (const group of reviewGroups) {
    reviewCounts.set(group.decision, group._count._all);
  }

  const totalReviews = reviewGroups.reduce((sum, group) => sum + group._count._all, 0);
  const approveReviews = reviewCounts.get('approve') ?? 0;
  const rejectReviews = reviewCounts.get('reject') ?? 0;

  return {
    totalTasks,
    statusCounts,
    averageScore,
    passRate: totalReviews === 0 ? 0 : roundToTwo((approveReviews / totalReviews) * 100),
    rejectRate: totalReviews === 0 ? 0 : roundToTwo((rejectReviews / totalReviews) * 100),
    scoreCounts,
    annotatorCounts,
  };
}
