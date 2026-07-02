import { prisma } from '../db.js';
import { AppError } from '../middleware/error-handler.js';
import type { CreateDatasetInput } from '../schemas/dataset.schema.js';
import type { DatasetRow } from '../types/domain.js';

export async function listDatasets(): Promise<DatasetRow[]> {
  const datasets = await prisma.dataset.findMany({
    include: {
      _count: {
        select: { tasks: true },
      },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  return datasets.map(({ _count, ...dataset }) => ({
    ...dataset,
    taskCount: _count.tasks,
  }));
}

export async function createDataset(input: CreateDatasetInput): Promise<DatasetRow> {
  const dataset = await prisma.dataset.create({
    data: {
      name: input.name,
      description: input.description,
    },
    include: {
      _count: {
        select: { tasks: true },
      },
    },
  });

  const { _count, ...rest } = dataset;
  return {
    ...rest,
    taskCount: _count.tasks,
  };
}

export async function deleteDataset(id: string): Promise<void> {
  const dataset = await prisma.dataset.findUnique({
    where: { id },
    select: { id: true },
  });

  if (dataset === null) {
    throw new AppError(404, '数据集不存在');
  }

  await prisma.dataset.delete({ where: { id } });
}
