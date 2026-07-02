import { prisma } from '../db.js';
import { AppError } from '../middleware/error-handler.js';

async function ensureDatasetExists(datasetId: string): Promise<void> {
  const dataset = await prisma.dataset.findUnique({
    where: { id: datasetId },
    select: { id: true },
  });

  if (dataset === null) {
    throw new AppError(404, '数据集不存在');
  }
}

export async function exportReviewedJsonl(datasetId: string): Promise<string> {
  await ensureDatasetExists(datasetId);

  const tasks = await prisma.task.findMany({
    where: {
      datasetId,
      status: 'reviewed',
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      annotations: {
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 1,
      },
      reviews: {
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 1,
      },
    },
  });

  return tasks
    .map((task) => {
      const latestAnnotation = task.annotations[0];
      const latestReview = task.reviews[0];

      return JSON.stringify({
        input: task.input,
        referenceAnswer: task.referenceAnswer,
        modelAnswer: task.modelAnswer,
        score: latestAnnotation?.score ?? null,
        annotationComment: latestAnnotation?.comment ?? '',
        reviewDecision: latestReview?.decision ?? '',
        reviewComment: latestReview?.comment ?? '',
      });
    })
    .join('\n');
}
