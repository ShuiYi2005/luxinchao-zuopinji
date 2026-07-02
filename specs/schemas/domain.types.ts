/**
 * LabelOps Studio — 领域类型规范
 *
 * 此为规范事实源（source of truth）。
 * 前端 src/types/domain.ts 必须与此文件保持一致。
 * 后端 Zod schema 和 Prisma 类型以此为准。
 *
 * 版本: v1.0
 * 最后更新: 2026-06-29
 */

// ─── 基础枚举 ───────────────────────────────────────────────

/** 用户角色 */
export type Role = 'admin' | 'annotator' | 'reviewer';

/** 任务状态机（严格顺序不可逆） */
export type TaskStatus = 'unlabeled' | 'labeled' | 'reviewed' | 'rejected';

/**
 * 标注分数
 * -1 = 差（事实错误/答非所问）
 *  0 = 一般（基本可用但欠缺细节）
 *  1 = 好（事实准确/表达清晰）
 */
export type Score = -1 | 0 | 1;

/**
 * 复审决策
 * approve  = 通过（task → reviewed）
 * reject   = 驳回（task → rejected）
 * needs_fix = 退回修改（task → unlabeled）
 */
export type ReviewDecision = 'approve' | 'reject' | 'needs_fix';

// ─── 核心实体 ───────────────────────────────────────────────

export type Dataset = {
  id: string;
  name: string;
  description: string;
  createdAt: string;   // ISO datetime
  taskCount: number;   // 计算字段：该数据集下的 task 总数
};

export type Task = {
  id: string;
  datasetId: string;
  input: string;
  referenceAnswer: string;
  modelAnswer: string;
  status: TaskStatus;
  assignedTo: string;
  createdAt: string;   // ISO datetime
  updatedAt: string;   // ISO datetime
};

export type Annotation = {
  id: string;
  taskId: string;
  annotator: string;   // 用户名
  score: Score;
  comment: string;
  createdAt: string;   // ISO datetime
};

export type Review = {
  id: string;
  taskId: string;
  reviewer: string;    // 用户名
  decision: ReviewDecision;
  comment: string;
  createdAt: string;   // ISO datetime
};

// ─── 复合类型 ───────────────────────────────────────────────

/** 任务列表行（含最新标注/复审快照） */
export type TaskRow = Task & {
  latestAnnotation: Annotation | null;
  latestReview: Review | null;
};

/** 任务详情页聚合 */
export type TaskDetail = {
  task: Task;
  annotations: Annotation[];
  reviews: Review[];
  latestAnnotation: Annotation | null;
  latestReview: Review | null;
};

/** 完整快照（全量同步用） */
export type LabelOpsSnapshot = {
  datasets: Dataset[];
  tasks: Task[];
  annotations: Annotation[];
  reviews: Review[];
};

// ─── 请求类型 ───────────────────────────────────────────────

/** 标注提交（服务端从 X-Username 读取 annotator） */
export type SubmitAnnotationInput = {
  taskId: string;
  score: Score;
  comment: string;
};

/** 复审提交（服务端从 X-Username 读取 reviewer） */
export type SubmitReviewInput = {
  taskId: string;
  decision: ReviewDecision;
  comment: string;
};

/** 创建数据集 */
export type CreateDatasetInput = {
  name: string;
  description: string;
};

/** JSONL 导入 */
export type ImportJsonlInput = {
  datasetId: string;
  jsonlText: string;
};

/** 任务查询 */
export type TaskQuery = {
  datasetId?: string;
  status?: TaskStatus;
  keyword?: string;
  page?: number;
  pageSize?: number;
};

// ─── 响应类型 ───────────────────────────────────────────────

/** 标注提交响应 */
export type SubmitAnnotationResponse = {
  annotation: Annotation;
  task: { id: string; status: TaskStatus; updatedAt: string };
};

/** 复审提交响应 */
export type SubmitReviewResponse = {
  review: Review;
  task: { id: string; status: TaskStatus; updatedAt: string };
};

/** 分页任务列表 */
export type PaginatedTasks = {
  tasks: TaskRow[];
  total: number;
  page: number;
  pageSize: number;
};

/** JSONL 导入结果 */
export type ImportResult = {
  imported: number;
  errors?: Array<{ line: number; message: string }>;
};

/** 质检统计 */
export type PlatformStats = {
  totalTasks: number;
  statusCounts: Record<TaskStatus, number>;
  averageScore: number;
  passRate: number;     // approve 的 review / review 总数 × 100
  rejectRate: number;   // reject 的 review / review 总数 × 100
  scoreCounts: Record<Score, number>;
  annotatorCounts: Record<string, number>;
};

// ─── 通用 ───────────────────────────────────────────────────

/** 统一错误格式 */
export type ApiError = {
  error: string;
  details?: unknown;
};

/** 用户身份（从请求头解析） */
export type RequestUser = {
  role: Role;
  username: string;
};
