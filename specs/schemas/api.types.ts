/**
 * LabelOps Studio — API 请求/响应类型规范
 *
 * 定义每个端点的精确输入输出。
 * 后端 Zod schema 和前端 API 客户端以此为准。
 *
 * 版本: v1.0
 */

import type {
  Annotation,
  CreateDatasetInput,
  Dataset,
  ImportJsonlInput,
  ImportResult,
  PaginatedTasks,
  PlatformStats,
  Review,
  SubmitAnnotationInput,
  SubmitAnnotationResponse,
  SubmitReviewInput,
  SubmitReviewResponse,
  TaskDetail,
  TaskQuery,
} from './domain.types';

// ─── 端点签名 ───────────────────────────────────────────────

/**
 * 所有端点统一前缀: /api
 * 请求头 (Demo 级权限):
 *   X-User-Role:  admin | annotator | reviewer
 *   X-Username:   当前用户名
 * 错误响应（所有端点）:
 *   { error: string, details?: unknown }
 * 分页请求参数:
 *   page: number (1-based, default 1)
 *   pageSize: number (default 20)
 */

export interface LabelOpsApiSpec {
  // ── Dataset ──

  /** GET /api/datasets */
  listDatasets(): Promise<Dataset[]>;

  /** POST /api/datasets */
  createDataset(input: CreateDatasetInput): Promise<Dataset>;

  /** DELETE /api/datasets/:id */
  deleteDataset(id: string): Promise<void>;

  // ── Task ──

  /** GET /api/tasks?...
   * 筛选：datasetId, status, keyword
   * 分页：page, pageSize
   * keyword 搜索：input / modelAnswer / annotation.comment
   */
  listTasks(query?: TaskQuery): Promise<PaginatedTasks>;

  /** GET /api/tasks/:id
   * 返回任务详情 + 全部标注/复审记录 + latest
   */
  getTaskDetail(id: string): Promise<TaskDetail>;

  /** POST /api/tasks/import-jsonl
   * 校验每行：合法 JSON → 含 input 字段
   * 全部成功 → 201 { imported }
   * 部分成功 → 200 { imported, errors: [{ line, message }] }
   * 全部失败 → 400 { error, details: { errors, totalLines } }
   * 空内容   → 400 { error: "导入内容为空" }
   */
  importTasks(input: ImportJsonlInput): Promise<ImportResult>;

  // ── Annotation ──

  /** GET /api/annotations?taskId=xxx */
  listAnnotations(taskId: string): Promise<Annotation[]>;

  /** POST /api/annotations
   * annotator 从 X-Username 请求头读取，不从 body 读取
   * 事务：创建 annotation + task.status → labeled
   * 返回含 task 新状态
   */
  createAnnotation(input: SubmitAnnotationInput): Promise<SubmitAnnotationResponse>;

  // ── Review ──

  /** GET /api/reviews?taskId=xxx */
  listReviews(taskId: string): Promise<Review[]>;

  /** POST /api/reviews
   * reviewer 从 X-Username 请求头读取，不从 body 读取
   * 事务：创建 review + task.status 按 decision 变更
   * 返回含 task 新状态
   */
  createReview(input: SubmitReviewInput): Promise<SubmitReviewResponse>;

  // ── Stats ──

  /** GET /api/stats/dashboard?datasetId=xxx */
  getDashboardStats(datasetId: string): Promise<PlatformStats>;

  // ── Export ──

  /** GET /api/exports/reviewed-jsonl?datasetId=xxx
   * Content-Type: application/x-ndjson
   * 只导出 status === "reviewed" 的任务
   * score/annotationComment → latestAnnotation
   * reviewDecision/reviewComment → latestReview
   */
  exportReviewedJsonl(datasetId: string): Promise<string>;
}
