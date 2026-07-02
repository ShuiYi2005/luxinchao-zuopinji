import type { Annotation, Dataset, Review, Task } from '@prisma/client';

export interface DatasetRow extends Dataset {
  taskCount: number;
}

export interface TaskRow extends Task {
  latestAnnotation: Annotation | null;
  latestReview: Review | null;
}

export interface TaskDetail {
  task: Task;
  annotations: Annotation[];
  reviews: Review[];
  latestAnnotation: Annotation | null;
  latestReview: Review | null;
}

export interface PaginatedTasks {
  tasks: TaskRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ImportLineError {
  line: number;
  message: string;
}

export interface ImportResult {
  imported: number;
  errors?: ImportLineError[];
}

export interface TaskStatusSummary {
  id: string;
  status: string;
  updatedAt: Date;
}

export interface SubmitAnnotationResult {
  annotation: Annotation;
  task: TaskStatusSummary;
}

export interface SubmitReviewResult {
  review: Review;
  task: TaskStatusSummary;
}

export interface StatusCounts {
  unlabeled: number;
  labeled: number;
  reviewed: number;
  rejected: number;
}

export interface ScoreCounts {
  '-1': number;
  '0': number;
  '1': number;
}

export interface PlatformStats {
  totalTasks: number;
  statusCounts: StatusCounts;
  averageScore: number;
  passRate: number;
  rejectRate: number;
  scoreCounts: ScoreCounts;
  annotatorCounts: Record<string, number>;
}
