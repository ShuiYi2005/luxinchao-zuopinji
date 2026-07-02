import type { Annotation, Review, Task } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../middleware/error-handler.js';
import type { ImportJsonlInput, TaskQuery } from '../schemas/task.schema.js';
import type { ImportLineError, ImportResult, PaginatedTasks, TaskDetail, TaskRow } from '../types/domain.js';

interface ParsedTaskLine {
  input: string;
  referenceAnswer: string;
  modelAnswer: string;
}

interface TaskWithLatestRelations extends Task {
  annotations: Annotation[];
  reviews: Review[];
}

function includesKeyword(value: string | null | undefined, keyword: string): boolean {
  return (value ?? '').toLocaleLowerCase().includes(keyword);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJsonl(jsonlText: string): {
  validRows: ParsedTaskLine[];
  errors: ImportLineError[];
  totalLines: number;
} {
  const validRows: ParsedTaskLine[] = [];
  const errors: ImportLineError[] = [];
  let totalLines = 0;

  jsonlText.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (line.length === 0) {
      return;
    }

    const lineNumber = index + 1;
    totalLines += 1;

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      errors.push({ line: lineNumber, message: `第 ${lineNumber} 行不是合法 JSON` });
      return;
    }

    if (!isObject(parsed) || typeof parsed.input !== 'string' || parsed.input.trim().length === 0) {
      errors.push({ line: lineNumber, message: `第 ${lineNumber} 行缺少 input 字段` });
      return;
    }

    validRows.push({
      input: parsed.input,
      referenceAnswer: typeof parsed.referenceAnswer === 'string' ? parsed.referenceAnswer : '',
      modelAnswer: typeof parsed.modelAnswer === 'string' ? parsed.modelAnswer : '',
    });
  });

  return { validRows, errors, totalLines };
}

function taskWithLatest(task: TaskWithLatestRelations): TaskRow {
  const { annotations, reviews, ...rest } = task;

  return {
    ...rest,
    latestAnnotation: annotations[0] ?? null,
    latestReview: reviews[0] ?? null,
  };
}

export async function listTasks(query: TaskQuery): Promise<PaginatedTasks> {
  const tasks = await prisma.task.findMany({
    where: {
      datasetId: query.datasetId,
      status: query.status,
    },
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
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  const keyword = query.keyword?.toLocaleLowerCase();
  const rows = tasks.map(taskWithLatest).filter((task) => {
    if (keyword === undefined || keyword.length === 0) {
      return true;
    }

    return (
      includesKeyword(task.input, keyword) ||
      includesKeyword(task.modelAnswer, keyword) ||
      includesKeyword(task.latestAnnotation?.comment, keyword) ||
      includesKeyword(task.latestReview?.comment, keyword)
    );
  });

  const start = (query.page - 1) * query.pageSize;

  return {
    tasks: rows.slice(start, start + query.pageSize),
    total: rows.length,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function getTaskDetail(id: string): Promise<TaskDetail> {
  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      annotations: {
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      },
      reviews: {
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      },
    },
  });

  if (task === null) {
    throw new AppError(404, '资源不存在');
  }

  const { annotations, reviews, ...taskFields } = task;

  return {
    task: taskFields,
    annotations,
    reviews,
    latestAnnotation: annotations[0] ?? null,
    latestReview: reviews[0] ?? null,
  };
}

export async function importTasksFromJsonl(input: ImportJsonlInput): Promise<ImportResult> {
  const dataset = await prisma.dataset.findUnique({
    where: { id: input.datasetId },
    select: { id: true },
  });

  if (dataset === null) {
    throw new AppError(404, '数据集不存在');
  }

  if (input.jsonlText.trim().length === 0) {
    throw new AppError(400, '导入内容为空');
  }

  const { validRows, errors, totalLines } = parseJsonl(input.jsonlText);

  if (validRows.length === 0) {
    throw new AppError(400, '导入失败，全部行均无效', { errors, totalLines });
  }

  await prisma.task.createMany({
    data: validRows.map((row) => ({
      datasetId: input.datasetId,
      input: row.input,
      referenceAnswer: row.referenceAnswer,
      modelAnswer: row.modelAnswer,
      status: 'unlabeled',
    })),
  });

  if (errors.length > 0) {
    return { imported: validRows.length, errors };
  }

  return { imported: validRows.length };
}
