# LabelOps Studio — 统一后端基础契约

> 版本: v1.0
> 日期: 2026-06-29
> 状态: **正式生效 — 三个并行子任务的共同事实源**
> 前置 Spec 文件: 架构设计、Gap Analysis、domain.types、api.types、labelops-api.yaml、schema.prisma、RULES.md、TESTING.md、DONE.md

---

## 本契约的定位

本契约从现有 Spec 文件中提取、统一、固化所有后端实现的共同基础。**三个并行子任务（Admin、Annotator、Reviewer/Quality）必须在各自范围内严格遵守本契约，不得自创同义路由、自定义状态机、改变错误格式、或绕过共享基础文件。**

当任何现有 Spec 文件与本文冲突时，**以本文为准**。

---

## 一、API 路由事实源

### 最终路由表（不允许子任务新增同义路由）

| 方法 | 路径 | 说明 | 所属子任务 |
|------|------|------|-----------|
| GET | `/api/datasets` | 数据集列表 | A |
| POST | `/api/datasets` | 创建数据集 | A |
| DELETE | `/api/datasets/:id` | 删除数据集 | A |
| GET | `/api/tasks` | 任务列表（筛选+搜索+分页） | A |
| GET | `/api/tasks/:id` | 任务详情（含历史记录+latest） | A/B/C 共享 |
| POST | `/api/tasks/import-jsonl` | JSONL 导入任务 | A |
| GET | `/api/annotations?taskId=` | 查询标注记录（按 taskId 过滤） | B |
| POST | `/api/annotations` | 提交标注 | B |
| GET | `/api/reviews?taskId=` | 查询复审记录（按 taskId 过滤） | C |
| POST | `/api/reviews` | 提交复审 | C |
| GET | `/api/stats/dashboard?datasetId=` | 质检统计 | C |
| GET | `/api/exports/reviewed-jsonl?datasetId=` | 导出 reviewed JSONL | C |

**禁止:** 任何子任务不得新增与此表冲突的同义路由（如 `/api/task-list` = `/api/tasks`）。

### 路由挂载规范

- 所有路由在 `backend/src/index.ts` 中统一注册
- 每个 router 文件只对应一个资源前缀
- router 文件名 = 资源名（复数），如 `routers/datasets.ts`

---

## 二、统一权限规则

### 2.1 身份来源

- 从 HTTP 请求头 `X-User-Role` 和 `X-Username` 获取
- 由 `middleware/role-guard.ts` 解析并附加到 `req.user`
- `req.user` 类型: `{ role: Role, username: string }`

### 2.2 写操作权限

| 端点 | 允许的角色 | 缺少 header | 角色不匹配 |
|------|-----------|-------------|-----------|
| `POST /api/datasets` | **admin** | 400 `"Session required"` | 403 `"Forbidden"` |
| `DELETE /api/datasets/:id` | **admin** | 同上 | 同上 |
| `POST /api/tasks/import-jsonl` | **admin** | 同上 | 同上 |
| `POST /api/annotations` | **annotator** + admin | 同上 | 同上 |
| `POST /api/reviews` | **reviewer** + admin | 同上 | 同上 |

### 2.3 读操作权限

| 端点 | 权限说明 |
|------|---------|
| `GET /api/datasets` | 任意角色（含缺失→demo readonly） |
| `GET /api/tasks` | 任意角色 |
| `GET /api/tasks/:id` | 任意角色 |
| `GET /api/annotations` | 任意角色 |
| `GET /api/reviews` | 任意角色 |
| `GET /api/stats/dashboard` | 任意角色 |
| `GET /api/exports/reviewed-jsonl` | **admin only**（导出不是普通读操作） |

### 2.4 权限中间件实现策略

```typescript
// role-guard.ts 提供两个函数:

// 1. parseIdentity — 解析请求头，挂载到 req.user
//    读操作 header 缺失 → req.user = { role: 'anonymous', username: 'demo' }
//    写操作 header 缺失 → 抛 AppError(400, 'Session required')

// 2. requireRole(...roles) — 路由级 guard
//    示例: router.post('/', requireRole('admin'), handler)
//    角色不在允许列表 → 抛 AppError(403, 'Forbidden')
```

### 2.5 身份来源（标注/复审）

- `POST /api/annotations`: `annotator` **必须**从 `req.user.username` 获取，不从 body 读取。body 中即使传了 `annotator` 字段也必须忽略。
- `POST /api/reviews`: `reviewer` **必须**从 `req.user.username` 获取，不从 body 读取。body 中即使传了 `reviewer` 字段也必须忽略。

---

## 三、统一错误格式

### 3.1 格式定义

所有 API 错误响应使用统一格式：

```json
{ "error": "人类可读的错误描述", "details": { /* 可选的结构化信息 */ } }
```

### 3.2 通用 HTTP 状态码

| 状态码 | 含义 | 典型场景 |
|--------|------|---------|
| **400** | 参数错误 / 状态错误 / Session required | Zod 校验失败、非法状态流转、缺少身份 header |
| **403** | 权限不足 | 角色不匹配（如 annotator 试图创建数据集） |
| **404** | 资源不存在 | datasetId/taskId 在数据库查不到 |
| **500** | 未预期错误 | Prisma 连接失败、代码异常 |

### 3.3 AppError 类

```typescript
class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}
```

### 3.4 error-handler.ts 行为

- 捕获 `AppError` → 按 `statusCode` + `message` + `details` 响应
- 捕获 `Prisma` 错误 → 500
- 捕获未知错误 → 500 `{ error: "Internal server error" }`
- **禁止** 空 catch 块静默吞异常

---

## 四、统一状态机

### 4.1 合法流转

```
unlabeled  ──(annotate)──→  labeled
labeled    ──(approve)──→  reviewed
labeled    ──(reject)───→  rejected
labeled    ──(needs_fix)─→ unlabeled
```

### 4.2 约束

- **不允许**其他任何状态转换（如 unlabeled → reviewed、reviewed → labeled 等）
- 任何非法状态转换 → service 层返回 400 `{ error: "只能标注 unlabeled 状态的任务" }`
- 状态转换的合法性检查在 `task-workflow.service.ts` 中统一完成

### 4.3 decision → status 映射

| decision | 新 status |
|----------|-----------|
| `approve` | `reviewed` |
| `reject` | `rejected` |
| `needs_fix` | `unlabeled` |

---

## 五、统一事务规则

### 5.1 必须使用 $transaction 的操作

以下操作必须在同一个 Prisma `$transaction` 中完成原子提交：

**事务 1: 创建 Annotation**
```
prisma.$transaction([
  1. 查询 Task（findUniqueOrThrow，用于校验状态）
  2. 校验 task.status === 'unlabeled'（否则中止事务并抛 AppError 400）
  3. 创建 Annotation（prisma.annotation.create）
  4. 更新 Task.status = 'labeled'（prisma.task.update）
  5. 返回 { annotation, task: { id, status, updatedAt } }
])
```

**事务 2: 创建 Review**
```
prisma.$transaction([
  1. 查询 Task（findUniqueOrThrow，用于校验状态）
  2. 校验 task.status === 'labeled'（否则中止事务并抛 AppError 400）
  3. 创建 Review（prisma.review.create）
  4. 更新 Task.status → decision 映射值（prisma.task.update）
  5. 返回 { review, task: { id, status, updatedAt } }
])
```

### 5.2 禁止的行为

- `annotation.service.ts` 和 `review.service.ts` **不得直接调用** `prisma.task.update` 修改 status
- 所有 status 变更须通过 `task-workflow.service.ts` 完成
- 不允许在事务外分别创建记录和更新状态

---

## 六、统一查询语义

### 6.1 GET /api/tasks 查询参数

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `datasetId` | string | 否 | — | 按数据集过滤 |
| `status` | string | 否 | — | `unlabeled` / `labeled` / `reviewed` / `rejected` |
| `keyword` | string | 否 | — | 模糊搜索（见 6.2） |
| `page` | integer | 否 | 1 | 从 1 开始 |
| `pageSize` | integer | 否 | 20 | 最大 100 |

### 6.2 keyword 搜索范围

keyword 必须至少搜索以下字段（建议全部覆盖）:

| 字段 | 必须 | 说明 |
|------|------|------|
| `task.input` | **是** | 任务输入 |
| `task.modelAnswer` | **是** | 模型回答 |
| `latestAnnotation.comment` | **是** | 最新标注备注 |
| `latestReview.comment` | **建议** | 最新复审备注 |

搜索逻辑: 任一字段包含 keyword（大小写不敏感）即匹配。
性能提示: SQLite 不支持全文索引，用 `LIKE %keyword%` 实现，数据量大时考虑限制。

### 6.3 TaskRow 结构

```typescript
type TaskRow = {
  // Task 所有基础字段
  id: string;
  datasetId: string;
  input: string;
  referenceAnswer: string;
  modelAnswer: string;
  status: TaskStatus;
  assignedTo: string;
  createdAt: string;
  updatedAt: string;

  // 最新标注/复审快照
  latestAnnotation: Annotation | null;
  latestReview: Review | null;
};
```

### 6.4 latest 的计算规则

排序字段（优先级）:

1. `createdAt` **DESC** — 按创建时间降序
2. `id` **DESC** — 时间相同时按 ID 降序（UUID 排序保证确定性）

示例:

```sql
-- 逻辑等价
ORDER BY created_at DESC, id DESC
LIMIT 1
```

### 6.5 GET /api/tasks/:id 响应结构

```json
{
  "task": Task,
  "annotations": Annotation[],    // 按 createdAt DESC 排列
  "reviews": Review[],            // 按 createdAt DESC 排列
  "latestAnnotation": Annotation | null,
  "latestReview": Review | null
}
```

---

## 七、统一导入语义

### 7.1 输入

`POST /api/tasks/import-jsonl`

```json
{ "datasetId": "ds-cx", "jsonlText": "一行一条 JSON，\\n 分隔" }
```

### 7.2 校验规则（逐行处理）

| 行类型 | 处理方式 |
|--------|---------|
| 空行（trim 后为空） | 跳过，不计入 error |
| 非合法 JSON | 记录 `{ line: N, message: "第 N 行不是合法 JSON" }` |
| JSON 对象缺少 `input` 或 `input` 为空字符串 | 记录 `{ line: N, message: "第 N 行缺少 input 字段" }` |
| 合法行 | 创建 Task，status='unlabeled', datasetId 从请求取 |
| 可选字段 | `referenceAnswer`、`modelAnswer`（缺失时设为空字符串） |

### 7.3 响应

| 情况 | HTTP Status | Body |
|------|-------------|------|
| 全部成功（无 errors） | **201** | `{ "imported": number }` |
| 部分成功（部分合法部分无效） | **200** | `{ "imported": number, "errors": [{ "line": N, "message": "..." }, ...] }` |
| 全部失败（0 行合法） | **400** | `{ "error": "导入失败，全部行均无效", "details": { "errors": [...], "totalLines": number } }` |
| 内容为空 | **400** | `{ "error": "导入内容为空" }` |

### 7.4 datasetId 校验

- 导入前必须校验 `datasetId` 对应的 Dataset 存在
- 不存在 → 404 `{ error: "数据集不存在" }`

---

## 八、统一统计口径

### 8.1 GET /api/stats/dashboard 响应与公式

```json
{
  "totalTasks": 18,
  "statusCounts": { "unlabeled": 5, "labeled": 3, "reviewed": 8, "rejected": 2 },
  "averageScore": 0.65,
  "passRate": 72.73,
  "rejectRate": 18.18,
  "scoreCounts": { "-1": 3, "0": 4, "1": 11 },
  "annotatorCounts": { "linzhou": 7, "zhounin": 5, "chenche": 6 }
}
```

### 8.2 公式定义（必须遵守）

| 字段 | 公式 | 边界情况 |
|------|------|---------|
| `totalTasks` | `COUNT(task)` 该数据集下 task 总数 | — |
| `statusCounts` | `GROUP BY task.status` | 各 status 类型都要出现，值为 0 也要 |
| `averageScore` | `SUM(annotation.score) / COUNT(annotation)` | 无标注 → 返回 **0** |
| `passRate` | `(approve review 数 / review 总数) × 100` | review 总数为 0 → 返回 **0** |
| `rejectRate` | `(reject review 数 / review 总数) × 100` | review 总数为 0 → 返回 **0** |
| `scoreCounts` | `GROUP BY annotation.score` | 各 score 类型都要出现，值为 0 也要 |
| `annotatorCounts` | `GROUP BY annotation.annotator` | 按标注员姓名分组统计标注次数 |

> passRate/rejectRate 的分母是数据库中该数据集下**全部 review 记录的总数**（含 approve + reject + needs_fix），不是 reviewed 状态的任务数。这是为了准确反映复审行为的总量。

### 8.3 datasetId 校验

- 必须校验 `datasetId` 对应的 Dataset 存在
- 不存在 → 404 `{ error: "数据集不存在" }`

---

## 九、统一导出语义

### 9.1 端点

`GET /api/exports/reviewed-jsonl?datasetId=xxx`

### 9.2 权限

- **admin only**（参见 §2.3）
- 非 admin 角色 → 403 `{ error: "Forbidden" }`

### 9.3 响应格式

- Content-Type: `application/x-ndjson`
- Content-Disposition: `attachment; filename="labelops-{datasetId}-reviewed.jsonl"`

### 9.4 导出条件

- 只导出 `status === 'reviewed'` 的任务
- 每行字段:

```json
{
  "input": "原输入",
  "referenceAnswer": "参考答案",
  "modelAnswer": "模型回答",
  "score": 1,
  "annotationComment": "标注备注",
  "reviewDecision": "approve",
  "reviewComment": "复审备注"
}
```

### 9.5 latest 规则

- `score` / `annotationComment` → 该任务的 **latestAnnotation**（createdAt DESC, id DESC）
- `reviewDecision` / `reviewComment` → 该任务的 **latestReview**（createdAt DESC, id DESC）
- 无标注 → `score: null`, `annotationComment: ""`
- 无复审 → `reviewDecision: ""`, `reviewComment: ""`（但 reviewed 状态的任务一定有至少一条 approve review）

### 9.6 无数据

- 没有符合条件的数据 → 返回空字符串 `""`（Content-Type 不变）

---

## 十、统一后端共享文件边界

### 10.1 共享基础文件（由基础设施阶段先行创建，子任务不得修改）

| 文件 | 职责 | 创建者 |
|------|------|--------|
| `backend/package.json` | 依赖声明 | 基础设施 |
| `backend/tsconfig.json` | TypeScript 配置 | 基础设施 |
| `backend/prisma/schema.prisma` | 数据模型（已有，不改） | — |
| `backend/src/db.ts` | Prisma 客户端单例 | 基础设施 |
| `backend/src/index.ts` | Express 入口 + 路由注册 | 基础设施（路由注册行由子任务各自追加） |
| `backend/src/middleware/error-handler.ts` | 统一错误处理 | 基础设施 |
| `backend/src/middleware/role-guard.ts` | 身份解析 + 权限守卫 | 基础设施 |
| `backend/src/schemas/dataset.schema.ts` | Zod: dataset | 子任务 A |
| `backend/src/schemas/task.schema.ts` | Zod: task/import/query | 子任务 A |
| `backend/src/schemas/annotation.schema.ts` | Zod: annotation | 子任务 B |
| `backend/src/schemas/review.schema.ts` | Zod: review | 子任务 C |
| `backend/src/services/task-workflow.service.ts` | **状态流转核心** | 子任务 A（先完成，B/C 依赖） |

### 10.2 文件边界约束

- 子任务 A 负责创建 `task-workflow.service.ts`（B 和 C 依赖它来修改 task 状态）
- 子任务 B 的 `annotation.service.ts` **调用** `task-workflow.annotateTask()`，不直接改 status
- 子任务 C 的 `review.service.ts` **调用** `task-workflow.reviewTask()`，不直接改 status
- 子任务不得自行修改共享基础文件
- 如果确实需要修改共享文件，先回到主协调任务更新本契约，再统一修改

### 10.3 Schemas/Zod 与 domain 类型的对应关系

| Zod Schema 文件 | 对应的 domain 类型 | 核心约束 |
|-----------------|-------------------|---------|
| `dataset.schema.ts` | `CreateDatasetInput` | name 必填非空 |
| `task.schema.ts` | `TaskQuery`, `ImportJsonlInput` | page ≥ 1, pageSize ≤ 100 |
| `annotation.schema.ts` | `SubmitAnnotationInput` | score ∈ [-1, 0, 1] |
| `review.schema.ts` | `SubmitReviewInput` | decision ∈ [approve, reject, needs_fix] |

所有 Zod Schema 必须在 Prisma 约束之外**显式校验** `status`、`decision`、`score` 的合法取值，因为 SQLite 不提供枚举约束。

---

## 十一、现有 Spec 文件的冲突与最终口径

以下列出在整合过程中发现的冲突，最终口径**以本契约为准**:

| # | 冲突位置 | 冲突描述 | 最终口径 |
|---|---------|---------|---------|
| C1 | labelops-studio-architecture.md §4 | 将 GET /exports 列为"读操作 → demo readonly" | **改为 admin only**（导出不是普通读操作） |
| C2 | labelops-studio-architecture.md §4 | 角色权限矩阵未区分 annotator/reviewer 的写操作限制 | **明确** annotator 只能提交标注，reviewer 只能提交复审 |
| C3 | labelops-studio-architecture.md §4 / labelops-api.yaml | 导出端点缺少 header 参数和 403 响应 | 追加 X-User-Role/X-Username header + 403 响应 |
| C4 | labelops-studio-architecture.md §6 | keyword 搜索范围不定 | **强制** input + modelAnswer + latestAnnotation.comment；**建议** latestReview.comment |
| C5 | labelops-studio-architecture.md §6 | latest 排序未定义 tiebreaker | **统一** createdAt DESC → id DESC |
| C6 | labelops-studio-architecture.md §6 / api.types.ts | stats passRate/rejectRate 除数边界未定义 | **review 总数为 0 时返回 0** |
| C7 | labelops-api.yaml | 导出端点未定义 Content-Disposition | **增加** `attachment; filename=...` |
| C8 | labelops-api.yaml / labelops-studio-architecture.md | 所有写操作缺少 403 响应定义 | **增加** 403 Forbidden 响应 |
| C9 | POST /annotations POST /reviews | body 中 annotator/reviewer 处理方式不明确 | **必须忽略** body 中的 annotator/reviewer 字段 |

---

## 十二、三个并行后端子任务定义

### 子任务 A：Admin / Data Backend

**范围:**

| 文件 | 职责 |
|------|------|
| `backend/src/schemas/dataset.schema.ts` | Zod: 创建数据集的 name 校验 |
| `backend/src/schemas/task.schema.ts` | Zod: ImportJsonlInput、TaskQuery |
| `backend/src/services/dataset.service.ts` | 数据集 CRUD + taskCount 计算 |
| `backend/src/services/task.service.ts` | 任务列表（筛选+keyword+分页）、任务详情（含 annotations/reviews/latest 组装） |
| `backend/src/services/task-workflow.service.ts` | **状态流转核心** — annotateTask() + reviewTask() 事务实现 |
| `backend/src/routers/datasets.ts` | GET /datasets + POST /datasets + DELETE /datasets/:id |
| `backend/src/routers/tasks.ts` | GET /tasks + GET /tasks/:id + POST /tasks/import-jsonl |

**依赖:** task-workflow.service.ts 必须先完成（被子任务 B 和 C 依赖）
**不得修改:** `role-guard.ts` 的基础规则、`error-handler.ts`、`db.ts`、Prisma schema、review 状态流转、stats 公式、export 规则

**验收标准:**
- [ ] 数据集 CRUD：列表、创建、删除完整可用
- [ ] JSONL 导入：全部成功→201，部分成功→200+errors，全部失败→400+errors 列表
- [ ] 任务列表：支持 datasetId 筛选、status 筛选、keyword 搜索、分页
- [ ] 任务详情：返回 task + annotations + reviews + latestAnnotation + latestReview
- [ ] 数据集删除级联删除下属全部 task/annotation/review
- [ ] `task-workflow.service.ts` 的 `annotateTask()` 和 `reviewTask()` 经过单元验证

---

### 子任务 B：Annotator Backend

**范围:**

| 文件 | 职责 |
|------|------|
| `backend/src/schemas/annotation.schema.ts` | Zod: SubmitAnnotationInput（score ∈ [-1,0,1]） |
| `backend/src/services/annotation.service.ts` | 查询标注记录（按 taskId + 按 createdAt DESC） |
| `backend/src/routers/annotations.ts` | GET /annotations?taskId= + POST /annotations |

**依赖:** `task-workflow.service.ts` 的 `annotateTask()`（由子任务 A 提供）
**不得修改:** dataset CRUD、JSONL 导入规则、review 状态流转、stats 公式、export 规则、role-guard 基础规则

**验收标准:**
- [ ] annotator 从 `req.user.username`（即 X-Username）获取，不从 body 读取
- [ ] body 中的 annotator 字段被忽略
- [ ] unlabeled 任务标注后 status → labeled
- [ ] 返回 `{ annotation, task: { id, status, updatedAt } }`
- [ ] 非 unlabeled 任务 → 400
- [ ] 角色非 annotator + admin → 403
- [ ] 缺少 header → 400

---

### 子任务 C：Reviewer / Quality Backend

**范围:**

| 文件 | 职责 |
|------|------|
| `backend/src/schemas/review.schema.ts` | Zod: SubmitReviewInput（decision ∈ [approve, reject, needs_fix]） |
| `backend/src/services/review.service.ts` | 查询复审记录（按 taskId + 按 createdAt DESC） |
| `backend/src/services/stats.service.ts` | 质检统计（口径按 §8） |
| `backend/src/routers/reviews.ts` | GET /reviews?taskId= + POST /reviews |
| `backend/src/routers/stats.ts` | GET /stats/dashboard |
| `backend/src/routers/exports.ts` | GET /exports/reviewed-jsonl（admin only + Content-Disposition） |

**依赖:** `task-workflow.service.ts` 的 `reviewTask()`（由子任务 A 提供）
**不得修改:** annotation 创建规则、JSONL 导入规则、dataset CRUD、role-guard 基础规则

**验收标准:**
- [ ] reviewer 从 `req.user.username` 获取，不从 body 读取
- [ ] body 中的 reviewer 字段被忽略
- [ ] approve → reviewed, reject → rejected, needs_fix → unlabeled
- [ ] 返回 `{ review, task: { id, status, updatedAt } }`
- [ ] 非 labeled 任务 → 400
- [ ] 角色非 reviewer + admin → 403
- [ ] stats: 统计口径正确（passRate/rejectRate 分母 review 总数，除 0 返回 0）
- [ ] export: 只导 reviewed 任务、admin only、Content-Type x-ndjson、带 Content-Disposition
- [ ] 无 data 时 export 返回空字符串

---

## 十三、并行实施流程

```
Step 1: 基础设施 ── 创建共享基础文件
  package.json → tsconfig.json → db.ts → error-handler.ts → role-guard.ts → index.ts（骨架）
  
Step 2: 三个子任务并行 ────────────────┐
                                       │
  子任务 A ──────────────────────────  │
  schemas/dataset.schema.ts           │
  schemas/task.schema.ts              │
  dataset.service.ts                  │
  task.service.ts                     │
  task-workflow.service.ts  ←┐        │
  routers/datasets.ts         │        │
  routers/tasks.ts            │        │
                              │        │
  子任务 B ────────────────   │  ──────┤
  schemas/annotation.schema   │        │
  annotation.service.ts  ────┤── 调用 task-workflow.annotateTask()
  routers/annotations.ts     │        │
                              │        │
  子任务 C ────────────────   │  ──────┤
  schemas/review.schema.ts    │        │
  review.service.ts  ────────┤── 调用 task-workflow.reviewTask()
  stats.service.ts            │        │
  routers/reviews.ts          │        │
  routers/stats.ts            │        │
  routers/exports.ts          │        │
                              │        │
Step 3: 集成测试 ────────────  ────────┘
  index.ts 注册所有 router
  验证端到端流程
```

**关键约束:**
- 子任务 A **必须先完成** `task-workflow.service.ts`，B 和 C 才能运行
- B 和 C 可以直接等待 A 完成该文件后再开始，或在 A 完成前先完成自己的 schema/service（不含状态流转调用部分）
- 所有子任务完成后，统一在 `index.ts` 中注册所有 router

---

*文档结束 — 本契约自生效起成为三个并行子任务的共同事实源*
