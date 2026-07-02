import {
  initialAnnotations,
  initialDatasets,
  initialReviews,
  initialTasks
} from '../mockData';
import { httpLabelOpsApi, type Credentials, type LabelOpsApi } from '../api/labelopsApi';
import type {
  Annotation,
  CreateDatasetInput,
  ImportResult,
  ImportJsonlInput,
  LabelOpsSnapshot,
  PlatformStats,
  Review,
  ReviewDecision,
  Role,
  Score,
  SubmitAnnotationInput,
  SubmitReviewInput,
  Task,
  TaskStatus
} from '../types/domain';

export type Awaitable<T> = T | Promise<T>;

export type TaskRow = Task & {
  latestAnnotation?: Annotation;
  latestReview?: Review;
};

export type ImportTasksOutcome = {
  snapshot: LabelOpsSnapshot;
  result: ImportResult;
};

export type LabelOpsService = {
  setIdentity?(credentials: Credentials): void;
  reloadSnapshot(): Promise<LabelOpsSnapshot>;
  getSnapshot(): LabelOpsSnapshot;
  getStats(): PlatformStats;
  getLatestAnnotation(taskId: string): Annotation | undefined;
  getLatestReview(taskId: string): Review | undefined;
  getTaskRows(tasks?: Task[]): TaskRow[];
  getAnnotatorQueue(): Task[];
  getReviewerQueue(filters?: { score?: Score | 'all'; keyword?: string }): Task[];
  submitAnnotation(input: SubmitAnnotationInput): Awaitable<LabelOpsSnapshot>;
  submitReview(input: SubmitReviewInput): Awaitable<LabelOpsSnapshot>;
  createDataset(input: CreateDatasetInput): Awaitable<LabelOpsSnapshot>;
  deleteDataset(id: string): Awaitable<LabelOpsSnapshot>;
  importTasks(input: ImportJsonlInput): Awaitable<ImportTasksOutcome>;
  buildReviewedJsonl(datasetId: string): Awaitable<string>;
};

const emptySnapshot: LabelOpsSnapshot = {
  datasets: [],
  tasks: [],
  annotations: [],
  reviews: []
};

export function createMockLabelOpsService(seed?: Partial<LabelOpsSnapshot>): LabelOpsService {
  let snapshot: LabelOpsSnapshot = {
    datasets: seed?.datasets ?? initialDatasets,
    tasks: seed?.tasks ?? initialTasks,
    annotations: seed?.annotations ?? initialAnnotations,
    reviews: seed?.reviews ?? initialReviews
  };

  function getSnapshot(): LabelOpsSnapshot {
    return cloneSnapshot(snapshot);
  }

  function updateAndReturn(nextSnapshot: LabelOpsSnapshot): LabelOpsSnapshot {
    snapshot = nextSnapshot;
    return getSnapshot();
  }

  function submitAnnotation(input: SubmitAnnotationInput): LabelOpsSnapshot {
    const now = new Date().toISOString();
    const nextAnnotation: Annotation = {
      id: `ann-${Date.now()}`,
      createdAt: now,
      ...input
    };

    return updateAndReturn({
      ...snapshot,
      tasks: snapshot.tasks.map((task) =>
        task.id === input.taskId ? { ...task, status: 'labeled', updatedAt: now } : task
      ),
      annotations: [...snapshot.annotations, nextAnnotation]
    });
  }

  function submitReview(input: SubmitReviewInput): LabelOpsSnapshot {
    const statusByDecision: Record<ReviewDecision, TaskStatus> = {
      approve: 'reviewed',
      reject: 'rejected',
      needs_fix: 'unlabeled'
    };
    const now = new Date().toISOString();
    const nextReview: Review = {
      id: `rev-${Date.now()}`,
      createdAt: now,
      ...input
    };

    return updateAndReturn({
      ...snapshot,
      tasks: snapshot.tasks.map((task) =>
        task.id === input.taskId
          ? { ...task, status: statusByDecision[input.decision], updatedAt: now }
          : task
      ),
      reviews: [...snapshot.reviews, nextReview]
    });
  }

  function createDataset(input: CreateDatasetInput): LabelOpsSnapshot {
    const now = new Date().toISOString();
    return updateAndReturn({
      ...snapshot,
      datasets: [
        ...snapshot.datasets,
        {
          id: `ds-${Date.now()}`,
          name: input.name,
          description: input.description,
          createdAt: now,
          taskCount: 0
        }
      ]
    });
  }

  function deleteDataset(id: string): LabelOpsSnapshot {
    const taskIds = new Set(snapshot.tasks.filter((task) => task.datasetId === id).map((task) => task.id));
    return updateAndReturn({
      datasets: snapshot.datasets.filter((dataset) => dataset.id !== id),
      tasks: snapshot.tasks.filter((task) => task.datasetId !== id),
      annotations: snapshot.annotations.filter((annotation) => !taskIds.has(annotation.taskId)),
      reviews: snapshot.reviews.filter((review) => !taskIds.has(review.taskId))
    });
  }

  function importTasks(input: ImportJsonlInput): ImportTasksOutcome {
    if (!snapshot.datasets.some((dataset) => dataset.id === input.datasetId)) {
      throw new Error('数据集不存在');
    }

    if (input.jsonlText.trim().length === 0) {
      throw new Error('导入内容为空');
    }

    const now = new Date().toISOString();
    const errors: NonNullable<ImportResult['errors']> = [];
    const tasks: Task[] = [];

    input.jsonlText.split(/\r?\n/).forEach((rawLine, index) => {
      const line = rawLine.trim();
      if (!line) return;

      const lineNumber = index + 1;
      let row: unknown;
      try {
        row = JSON.parse(line);
      } catch {
        errors.push({ line: lineNumber, message: `第 ${lineNumber} 行不是合法 JSON` });
        return;
      }

      if (!isRecord(row) || typeof row.input !== 'string' || row.input.trim().length === 0) {
        errors.push({ line: lineNumber, message: `第 ${lineNumber} 行缺少 input 字段` });
        return;
      }

      tasks.push({
        id: `task-import-${Date.now()}-${index}`,
        datasetId: input.datasetId,
        input: row.input,
        referenceAnswer: typeof row.referenceAnswer === 'string' ? row.referenceAnswer : '',
        modelAnswer: typeof row.modelAnswer === 'string' ? row.modelAnswer : '',
        status: 'unlabeled',
        assignedTo: '',
        createdAt: now,
        updatedAt: now
      });
    });

    if (tasks.length === 0) {
      throw new Error('导入失败，全部行均无效');
    }

    const nextSnapshot = updateAndReturn({
      ...snapshot,
      datasets: snapshot.datasets.map((dataset) =>
        dataset.id === input.datasetId ? { ...dataset, taskCount: dataset.taskCount + tasks.length } : dataset
      ),
      tasks: [...snapshot.tasks, ...tasks]
    });

    return {
      snapshot: nextSnapshot,
      result: errors.length > 0 ? { imported: tasks.length, errors } : { imported: tasks.length }
    };
  }

  return {
    reloadSnapshot: async (): Promise<LabelOpsSnapshot> => getSnapshot(),
    getSnapshot,
    getStats: (): PlatformStats => calculateStats(snapshot.tasks, snapshot.annotations, snapshot.reviews),
    getLatestAnnotation: (taskId: string): Annotation | undefined => findLatest(snapshot.annotations, taskId),
    getLatestReview: (taskId: string): Review | undefined => findLatest(snapshot.reviews, taskId),
    getTaskRows: (tasks = snapshot.tasks): TaskRow[] => getTaskRows(snapshot, tasks),
    getAnnotatorQueue: (): Task[] => snapshot.tasks.filter((task) => task.status === 'unlabeled'),
    getReviewerQueue: (filters: { score?: Score | 'all'; keyword?: string } = {}): Task[] =>
      getReviewerQueue(snapshot, filters),
    submitAnnotation,
    submitReview,
    createDataset,
    deleteDataset,
    importTasks,
    buildReviewedJsonl: (datasetId: string): string => buildReviewedJsonlFromSnapshot(snapshot, datasetId)
  };
}

export function createHttpLabelOpsService(api: LabelOpsApi = httpLabelOpsApi): LabelOpsService {
  let snapshot: LabelOpsSnapshot = cloneSnapshot(emptySnapshot);

  async function reloadSnapshot(): Promise<LabelOpsSnapshot> {
    const datasets = await api.listDatasets();
    const tasks = await listAllTasks(api);
    const [annotations, reviews] = await Promise.all([
      api.listAnnotations(),
      api.listReviews()
    ]);

    snapshot = { datasets, tasks, annotations, reviews };
    return cloneSnapshot(snapshot);
  }

  async function runAndReload(operation: Promise<unknown>): Promise<LabelOpsSnapshot> {
    await operation;
    return reloadSnapshot();
  }

  async function runAndReloadWithResult<T>(operation: Promise<T>): Promise<{ snapshot: LabelOpsSnapshot; result: T }> {
    const result = await operation;
    const nextSnapshot = await reloadSnapshot();
    return { snapshot: nextSnapshot, result };
  }

  return {
    setIdentity(credentials: Credentials): void {
      api.setCredentials(credentials);
    },
    reloadSnapshot,
    getSnapshot: (): LabelOpsSnapshot => cloneSnapshot(snapshot),
    getStats: (): PlatformStats => calculateStats(snapshot.tasks, snapshot.annotations, snapshot.reviews),
    getLatestAnnotation: (taskId: string): Annotation | undefined => findLatest(snapshot.annotations, taskId),
    getLatestReview: (taskId: string): Review | undefined => findLatest(snapshot.reviews, taskId),
    getTaskRows: (tasks = snapshot.tasks): TaskRow[] => getTaskRows(snapshot, tasks),
    getAnnotatorQueue: (): Task[] => snapshot.tasks.filter((task) => task.status === 'unlabeled'),
    getReviewerQueue: (filters: { score?: Score | 'all'; keyword?: string } = {}): Task[] =>
      getReviewerQueue(snapshot, filters),
    submitAnnotation: (input: SubmitAnnotationInput): Promise<LabelOpsSnapshot> =>
      runAndReload(api.createAnnotation(input)),
    submitReview: (input: SubmitReviewInput): Promise<LabelOpsSnapshot> =>
      runAndReload(api.createReview(input)),
    createDataset: (input: CreateDatasetInput): Promise<LabelOpsSnapshot> =>
      runAndReload(api.createDataset(input)),
    deleteDataset: (id: string): Promise<LabelOpsSnapshot> =>
      runAndReload(api.deleteDataset(id)),
    importTasks: (input: ImportJsonlInput): Promise<ImportTasksOutcome> =>
      runAndReloadWithResult(api.importTasks(input)),
    buildReviewedJsonl: (datasetId: string): Promise<string> => api.exportReviewedJsonl(datasetId)
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function listAllTasks(api: LabelOpsApi): Promise<Task[]> {
  const pageSize = 100;
  const firstPage = await api.listTasks({ page: 1, pageSize });
  const tasks = [...firstPage.tasks];
  let page = 2;

  while (tasks.length < firstPage.total) {
    const nextPage = await api.listTasks({ page, pageSize });
    tasks.push(...nextPage.tasks);
    page += 1;
  }

  return tasks.map(({ latestAnnotation: _latestAnnotation, latestReview: _latestReview, ...task }) => task);
}

function getTaskRows(snapshot: LabelOpsSnapshot, tasks: Task[]): TaskRow[] {
  return tasks.map((task) => ({
    ...task,
    latestAnnotation: findLatest(snapshot.annotations, task.id),
    latestReview: findLatest(snapshot.reviews, task.id)
  }));
}

function getReviewerQueue(
  snapshot: LabelOpsSnapshot,
  filters: { score?: Score | 'all'; keyword?: string }
): Task[] {
  const score = filters.score ?? 'all';
  const keyword = (filters.keyword ?? '').toLowerCase();

  return snapshot.tasks.filter((task) => {
    const annotation = findLatest(snapshot.annotations, task.id);
    const matchesScore = score === 'all' || annotation?.score === score;
    const matchesKeyword = `${task.input} ${task.modelAnswer} ${task.assignedTo} ${annotation?.annotator ?? ''}`
      .toLowerCase()
      .includes(keyword);
    return task.status === 'labeled' && matchesScore && matchesKeyword;
  });
}

function calculateStats(tasks: Task[], annotations: Annotation[], reviews: Review[]): PlatformStats {
  const statusCounts: Record<TaskStatus, number> = {
    unlabeled: 0,
    labeled: 0,
    reviewed: 0,
    rejected: 0
  };
  const scoreCounts: Record<Score, number> = {
    [-1]: 0,
    0: 0,
    1: 0
  };
  const annotatorCounts: Record<string, number> = {};

  tasks.forEach((task) => {
    statusCounts[task.status] += 1;
  });

  annotations.forEach((annotation) => {
    scoreCounts[annotation.score] += 1;
    annotatorCounts[annotation.annotator] = (annotatorCounts[annotation.annotator] ?? 0) + 1;
  });

  const scoreTotal = annotations.reduce((sum, annotation) => sum + annotation.score, 0);
  const approvedCount = reviews.filter((review) => review.decision === 'approve').length;
  const rejectedCount = reviews.filter((review) => review.decision === 'reject').length;

  return {
    totalTasks: tasks.length,
    statusCounts,
    averageScore: annotations.length ? Number((scoreTotal / annotations.length).toFixed(2)) : 0,
    passRate: reviews.length ? Number(((approvedCount / reviews.length) * 100).toFixed(2)) : 0,
    rejectRate: reviews.length ? Number(((rejectedCount / reviews.length) * 100).toFixed(2)) : 0,
    scoreCounts,
    annotatorCounts
  };
}

function buildReviewedJsonlFromSnapshot(snapshot: LabelOpsSnapshot, datasetId: string): string {
  return snapshot.tasks
    .filter((task) => task.datasetId === datasetId && task.status === 'reviewed')
    .map((task) => {
      const annotation = findLatest(snapshot.annotations, task.id);
      const review = findLatest(snapshot.reviews, task.id);

      return JSON.stringify({
        input: task.input,
        referenceAnswer: task.referenceAnswer,
        modelAnswer: task.modelAnswer,
        score: annotation?.score ?? null,
        annotationComment: annotation?.comment ?? '',
        reviewDecision: review?.decision ?? '',
        reviewComment: review?.comment ?? ''
      });
    })
    .join('\n');
}

function findLatest<T extends Annotation | Review>(records: T[], taskId: string): T | undefined {
  return records
    .filter((record) => record.taskId === taskId)
    .sort((first, second) => {
      const timeDiff = Date.parse(second.createdAt) - Date.parse(first.createdAt);
      return timeDiff === 0 ? second.id.localeCompare(first.id) : timeDiff;
    })[0];
}

function cloneSnapshot(snapshot: LabelOpsSnapshot): LabelOpsSnapshot {
  return {
    datasets: snapshot.datasets.map((dataset) => ({ ...dataset })),
    tasks: snapshot.tasks.map((task) => ({ ...task })),
    annotations: snapshot.annotations.map((annotation) => ({ ...annotation })),
    reviews: snapshot.reviews.map((review) => ({ ...review }))
  };
}

function createDefaultService(): LabelOpsService {
  if (import.meta.env.MODE === 'test' || import.meta.env.VITE_USE_MOCK === 'true') {
    return createMockLabelOpsService();
  }

  return createHttpLabelOpsService();
}

export const labelOpsService = createDefaultService();
