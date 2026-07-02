export type Role = 'admin' | 'annotator' | 'reviewer';

export type TaskStatus = 'unlabeled' | 'labeled' | 'reviewed' | 'rejected';
export type Score = -1 | 0 | 1;
export type ReviewDecision = 'approve' | 'reject' | 'needs_fix';

export type Dataset = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  taskCount: number;
};

export type Task = {
  id: string;
  datasetId: string;
  input: string;
  referenceAnswer: string;
  modelAnswer: string;
  status: TaskStatus;
  assignedTo: string;
  createdAt: string;
  updatedAt: string;
};

export type Annotation = {
  id: string;
  taskId: string;
  annotator: string;
  score: Score;
  comment: string;
  createdAt: string;
};

export type Review = {
  id: string;
  taskId: string;
  reviewer: string;
  decision: ReviewDecision;
  comment: string;
  createdAt: string;
};

export type PlatformStats = {
  totalTasks: number;
  statusCounts: Record<TaskStatus, number>;
  averageScore: number;
  passRate: number;
  rejectRate: number;
  scoreCounts: Record<Score, number>;
  annotatorCounts: Record<string, number>;
};

export type LabelOpsSnapshot = {
  datasets: Dataset[];
  tasks: Task[];
  annotations: Annotation[];
  reviews: Review[];
};

export type SubmitAnnotationInput = Pick<Annotation, 'taskId' | 'annotator' | 'score' | 'comment'>;
export type SubmitReviewInput = Pick<Review, 'taskId' | 'reviewer' | 'decision' | 'comment'>;

export type CreateDatasetInput = {
  name: string;
  description: string;
};

export type ImportJsonlInput = {
  datasetId: string;
  jsonlText: string;
};

export type ImportResult = {
  imported: number;
  errors?: Array<{ line: number; message: string }>;
};

export type TaskRow = Task & {
  latestAnnotation: Annotation | null;
  latestReview: Review | null;
};

export type PaginatedTasks = {
  tasks: TaskRow[];
  total: number;
  page: number;
  pageSize: number;
};

export type SubmitAnnotationResponse = {
  annotation: Annotation;
  task: { id: string; status: TaskStatus; updatedAt: string };
};

export type SubmitReviewResponse = {
  review: Review;
  task: { id: string; status: TaskStatus; updatedAt: string };
};
