# LabelOps Studio — 技术设计文档

> 版本: v1.1
> 日期: 2026-06-29
> 状态: 待审查

---

## 1. 系统概述

LabelOps Studio 是一个面向数据团队的 AI 数据标注与质检工作台，支持数据集管理、JSONL 任务导入、人工标注、复审流程、质检统计和 reviewed 数据导出。

### 核心角色

| 角色 | 职责 | 可访问页面 |
|------|------|-----------|
| admin | 数据集管理、JSONL 导入、任务中心、质检统计、导出 | dashboard, datasets, tasks, quality, export |
| annotator | 任务标注 | mine, workbench, progress |
| reviewer | 任务复审 | pending, review, quality |

---

## 2. 技术栈

| 层 | 技术 | 版本约束 |
|---|------|---------|
| 前端框架 | React 19 + TypeScript 5.7 | — |
| 构建工具 | Vite 6 | — |
| 后端框架 | Express (Node.js) + TypeScript | Node >= 18 |
| 数据库 | SQLite | 通过 Prisma 管理 |
| ORM | Prisma 5+ | schema.prisma 定义 |
| 校验 | Zod 3+ | 与前端 domain 类型对齐 |
| 图标 | lucide-react 0.468 | — |
| 前端样式 | Plain CSS（无 Tailwind） | — |
| 后端测试 | Vitest + Supertest | — |
| 前端测试 | Vitest + Testing Library | 已有 |

---

## 3. 项目结构

```
E:\LabelOps Studio1.0\
├── frontend/                   ← 前端（从 wo-g 移入）
│   ├── src/
│   │   ├── types/domain.ts
│   │   ├── api/labelopsApi.ts
│   │   ├── services/labelopsService.ts
│   │   ├── components/
│   │   ├── App.tsx
│   │   └── styles.css
│   ├── package.json
│   └── vite.config.ts
├── backend/
│   ├── src/
│   │   ├── index.ts             ← Express 入口 + 中间件注册
│   │   ├── db.ts                ← Prisma 客户端单例
│   │   ├── routers/
│   │   │   ├── datasets.ts      ← /api/datasets
│   │   │   ├── tasks.ts         ← /api/tasks
│   │   │   ├── annotations.ts   ← /api/annotations
│   │   │   ├── reviews.ts       ← /api/reviews
│   │   │   ├── stats.ts         ← /api/stats
│   │   │   └── exports.ts       ← /api/exports
│   │   ├── services/
│   │   │   ├── dataset.service.ts
│   │   │   ├── task.service.ts
│   │   │   ├── task-workflow.service.ts  ← 状态流转集中管理
│   │   │   ├── annotation.service.ts
│   │   │   ├── review.service.ts
│   │   │   └── stats.service.ts
│   │   ├── schemas/             ← Zod 定义（与前端 domain.ts 一一对齐）
│   │   │   ├── dataset.schema.ts
│   │   │   ├── task.schema.ts
│   │   │   ├── annotation.schema.ts
│   │   │   └── review.schema.ts
│   │   └── middleware/
│   │       ├── error-handler.ts ← 统一错误格式 { error, details? }
│   │       └── role-guard.ts    ← 从 X-User-Role / X-Username 解析身份
│   ├── prisma/
│   │   └── schema.prisma
│   ├── tests/
│   │   ├── setup.ts
│   │   ├── test-import.ts
│   │   ├── test-annotation.ts
│   │   ├── test-review.ts
│   │   └── test-export.ts
│   ├── package.json
│   └── tsconfig.json
├── scripts/
│   └── seed.ts                  ← 种子数据（基于现有 mockData.ts）
├── specs/
│   └── designs/
│       └── labelops-studio-architecture.md  ← 本文档
├── docs/
│   ├── AGENTS.md
│   ├── ARCHITECTURE.md
│   ├── DECISIONS.md
│   ├── RULES.md
│   ├── BOOTSTRAP.md
│   ├── CONFIG.md
│   ├── DATA-LIFECYCLE.md
│   ├── CODE-STANDARD.md
│   ├── TESTING.md
│   └── DONE.md
├── handoff/                     ← 产品化交接包（实施后生成）
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
└── package.json                 ← 根 workspace（一键启动）
```

---

## 4. 权限与身份中间件

### Demo 级权限设计

不引入完整登录注册。通过 HTTP 请求头传递身份信息，前端在 `labelopsApi.ts` 中统一注入。

| 请求头 | 值示例 | 说明 |
|--------|--------|------|
| `X-User-Role` | `admin` / `annotator` / `reviewer` | 当前用户角色 |
| `X-Username` | `super_admin` / `linzhou` / `shenlan` | 当前用户名称 |

### `middleware/role-guard.ts`

```typescript
// 解析请求头，附加到 req.user
type RequestUser = { role: Role; username: string };
```

**权限规则:**
| 操作类型 | 端点 | 身份要求 | 缺少 header | 角色不匹配 |
|----------|------|---------|-------------|-----------|
| **写操作** | POST /datasets, DELETE /datasets/:id, POST /tasks/import-jsonl | admin 必填 | 400 `"Session required"` | 403 `"Forbidden"` |
| **写操作** | POST /annotations | annotator 或 admin 必填 | 同上 | 同上 |
| **写操作** | POST /reviews | reviewer 或 admin 必填 | 同上 | 同上 |
| **读操作** | GET /datasets, GET /tasks, GET /tasks/:id, GET /annotations, GET /reviews, GET /stats/dashboard | 非强制，Demo 友好 | 视为 readonly demo 用户 | — |
| **受保护读** | GET /exports/reviewed-jsonl | **admin 必填** | 400 `"Session required"` | 403 `"Forbidden"` |

**角色权限矩阵:**
| 角色 | 可执行的写操作 | 可读范围 |
|------|--------------|---------|
| `admin` | 创建/删除数据集、导入任务、导出数据 | 全部可读 |
| `annotator` | 仅提交标注 (`POST /annotations`) | 任务列表/详情、标注记录 |
| `reviewer` | 仅提交复审 (`POST /reviews`) | 任务列表/详情、复审记录 |

**中间件实现策略:**
```typescript
// 1. parseIdentity — 解析请求头，附加到 req.user
//    读操作 header 缺失 → req.user = { role: 'anonymous', username: 'demo' }
//    写操作 header 缺失 → 抛 AppError(400, 'Session required')

// 2. requireRole(...roles) — 路由级 guard，限制可访问的角色
//    用于写操作路由:
//      router.post('/', requireRole('admin'), handler)       // 数据集/导入
//      router.post('/', requireRole('annotator'), handler)   // 标注
//      router.post('/', requireRole('reviewer'), handler)    // 复审
```

### 标注/复审的身份来源

- `POST /api/annotations`：**不从 body 读 annotator**，从 `X-Username` 请求头读取。body 中即使包含 `annotator` 字段也必须**忽略**。
- `POST /api/reviews`：**不从 body 读 reviewer**，从 `X-Username` 请求头读取。body 中即使包含 `reviewer` 字段也必须**忽略**。
- 防止伪造他人操作记录

### 前端注入

在 `labelopsApi.ts` 的 `requestJson` 中自动附加请求头：

```typescript
headers: {
  'Content-Type': 'application/json',
  'X-User-Role': role,      // 从 App.tsx 的 state 取
  'X-Username': username,   // 从 App.tsx 的 state 取
}
```

---

## 5. 数据模型（Prisma Schema）

参见 `backend/prisma/schema.prisma`，核心实体：

### Dataset
- `id` (UUID, PK)
- `name` (String)
- `description` (String)
- `createdAt` (DateTime)
- `tasks` → Task[] (1:N 关系，级联删除)

### Task
- `id` (UUID, PK)
- `datasetId` (FK → Dataset)
- `input` (String)
- `referenceAnswer` (String, 可为空)
- `modelAnswer` (String, 可为空)
- `status` (String: "unlabeled" | "labeled" | "reviewed" | "rejected")
- `assignedTo` (String, 可为空)
- `createdAt` (DateTime)
- `updatedAt` (DateTime, @updatedAt)
- **Indexes**: `@@index([datasetId, status])` — 按数据集+状态筛选
- `annotations` → Annotation[] (1:N)
- `reviews` → Review[] (1:N)

### Annotation
- `id` (UUID, PK)
- `taskId` (FK → Task)
- `annotator` (String)
- `score` (Int: -1 | 0 | 1) — **Zod 层校验取值**
- `comment` (String, 默认为 "")
- `createdAt` (DateTime)
- **Indexes**: `@@index([taskId, createdAt])` — 按任务查标注历史

### Review
- `id` (UUID, PK)
- `taskId` (FK → Task)
- `reviewer` (String)
- `decision` (String: "approve" | "reject" | "needs_fix") — **Zod 层校验取值**
- `comment` (String, 默认为 "")
- `createdAt` (DateTime)
- **Indexes**: `@@index([taskId, createdAt])` — 按任务查复审历史

> 注：SQLite 不支持枚举约束，`status`、`decision`、`score` 的合法取值**必须**在 Zod schema 和 service 层校验，Prisma schema 只存字符串/整数。

### 状态机（强制约束）

```
unlabeled  ──(标注提交)──→  labeled
labeled    ──(approve)──→  reviewed
labeled    ──(reject)───→  rejected
labeled    ──(needs_fix)─→ unlabeled
```

**任何其他状态转换均视为非法，service 层返回 400。**

### 事务一致性

创建 Annotation/Review **与**更新 Task.status 必须在同一个 Prisma 事务中完成：

```typescript
// task-workflow.service.ts — 状态流转集中管理
async function annotateTask(taskId: string, data: { annotator, score, comment }) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.task.findUniqueOrThrow({ where: { id: taskId } });
    if (task.status !== 'unlabeled') throw new AppError(400, '任务不在 unlabeled 状态');
    const annotation = await tx.annotation.create({ data: { taskId, ...data } });
    const updated = await tx.task.update({
      where: { id: taskId },
      data: { status: 'labeled' }
    });
    return { annotation, task: { id: updated.id, status: updated.status, updatedAt: updated.updatedAt } };
  });
}
```

`annotation.service.ts` 和 `review.service.ts` 各自调用 `task-workflow.service.ts`，不直接操作 task 状态。

---

## 6. API 设计

### 通用约定

- Base URL: `/api`
- 请求/响应 Content-Type: `application/json`（导出接口除外）
- **统一错误格式（所有端点一致）**:

```json
{ "error": "人类可读的错误描述", "details": { /* 可选的结构化信息 */ } }
```

- 分页: query params `page`(1-based) 和 `pageSize`(默认 20)

### 端点列表

#### GET /api/datasets

`GET /api/datasets`

Response (200): `Dataset[]`

#### POST /api/datasets

`POST /api/datasets`

Body: `{ name: string, description: string }`
- 权限: admin only
- 校验: name 必填，非空

Response (201): `Dataset`
Response (403): `{ error: "Forbidden" }`

#### DELETE /api/datasets/:id

`DELETE /api/datasets/:id`

- 权限: admin only

Response (204): 无内容
Response (403): `{ error: "Forbidden" }`

---

#### GET /api/tasks

`GET /api/tasks?datasetId=xxx&status=labeled&keyword=xxx&page=1&pageSize=20`

Response (200):
```json
{
  "tasks": TaskRow[],
  "total": number,
  "page": number,
  "pageSize": number
}
```

`TaskRow` = Task 基础字段 + `latestAnnotation: Annotation | null` + `latestReview: Review | null`。

keyword 搜索范围（强制）: `input`、`modelAnswer`、`latestAnnotation.comment`。
keyword 搜索范围（建议）: `latestReview.comment`。

latest 排序规则: `createdAt DESC`，时间相同时按 `id DESC`（确保确定性排序）。

#### GET /api/tasks/:id

`GET /api/tasks/:id`

Response (200):
```json
{
  "task": Task,
  "annotations": Annotation[],
  "reviews": Review[],
  "latestAnnotation": Annotation | null,
  "latestReview": Review | null
}
```

- 标注页需要任务详情和已有标注（如重进入）
- 复审页需要任务详情、已有标注、历史复审记录
- **避免前端分散调用** GET /api/tasks + GET /api/annotations + GET /api/reviews

---

#### POST /api/tasks/import-jsonl

`POST /api/tasks/import-jsonl`

- 权限: admin only
Body: `{ datasetId: string, jsonlText: string }`

校验规则（逐行处理）:
1. 空行 → 跳过
2. 非合法 JSON → 记录错误 `{ line: 行号, message: "第 N 行不是合法 JSON" }`
3. JSON 缺少 `input` 字段或 input 为空字符串 → 记录错误 `{ line: 行号, message: "第 N 行缺少 input 字段" }`
4. 合法行 → 创建 Task（status: "unlabeled"）

Response:

| 情况 | HTTP 状态 | Body |
|------|-----------|------|
| 全部成功 | **201** | `{ imported: number }` |
| 部分成功 | **200** | `{ imported: number, errors: [{ line: number, message: string }] }` |
| 全部失败（无一行合法） | **400** | `{ error: "导入失败，全部行均无效", details: { errors: [...], totalLines: number } }` |

> 保证每行错误都能精确定位到行号。

---

#### GET /api/annotations

`GET /api/annotations?taskId=xxx`

Response (200): `Annotation[]`

#### POST /api/annotations

`POST /api/annotations`

Body: `{ taskId: string, score: -1|0|1, comment: string }`
- **annotator 不从 body 读取**，从 `X-Username` 请求头获取
- body 中即使包含 `annotator` 字段也必须**忽略**
- 权限: annotator 或 admin
- 校验:
  - score 必须是 -1、0 或 1（Zod 枚举）
  - taskId 对应的 task 必须存在且 status === "unlabeled"
- 事务: 创建 Annotation + Task.status → "labeled"

Response (201):
```json
{
  "annotation": { /* Annotation 完整字段 */ },
  "task": { "id": string, "status": "labeled", "updatedAt": "ISO datetime" }
}
```
Response (400): `{ error: "只能标注 unlabeled 状态的任务" }`
Response (403): `{ error: "Forbidden" }`

> 返回 task 新状态供前端直接更新，无需额外请求。

---

#### GET /api/reviews

`GET /api/reviews?taskId=xxx`

Response (200): `Review[]`

#### POST /api/reviews

`POST /api/reviews`

Body: `{ taskId: string, decision: "approve"|"reject"|"needs_fix", comment: string }`
- **reviewer 不从 body 读取**，从 `X-Username` 请求头获取
- body 中即使包含 `reviewer` 字段也必须**忽略**
- 权限: reviewer 或 admin
- 校验:
  - decision 必须是 "approve"、"reject" 或 "needs_fix"（Zod 枚举）
  - taskId 对应的 task 必须存在且 status === "labeled"
- 事务: 创建 Review + Task.status 根据 decision 变更

Response (201):
```json
{
  "review": { /* Review 完整字段 */ },
  "task": { "id": string, "status": "reviewed"|"rejected"|"unlabeled", "updatedAt": "ISO datetime" }
}
```
Response (400): `{ error: "只能复审 labeled 状态的任务" }`
Response (403): `{ error: "Forbidden" }`

---

#### GET /api/stats/dashboard

`GET /api/stats/dashboard?datasetId=xxx`

Response (200):
```json
{
  "totalTasks": number,
  "statusCounts": { "unlabeled": 5, "labeled": 3, "reviewed": 8, "rejected": 2 },
  "averageScore": 0.65,
  "passRate": 72.73,
  "rejectRate": 18.18,
  "scoreCounts": { "-1": 3, "0": 4, "1": 11 },
  "annotatorCounts": { "linzhou": 7, "zhounin": 5, "chenche": 6 }
}
```

**公式说明（必读）:**

| 字段 | 公式 | 边界情况 |
|------|------|---------|
| `totalTasks` | 该数据集下 task 总数 | — |
| `statusCounts` | 按 status 分组 count | 各 status 值均出现（0 也要） |
| `averageScore` | `sum(annotation.score) / count(annotation)` | 无标注时返回 **0** |
| `passRate` | `(approve 的 review 数 / review 总数) × 100` | review 总数为 0 时返回 **0** |
| `rejectRate` | `(reject 的 review 数 / review 总数) × 100` | review 总数为 0 时返回 **0** |
| `scoreCounts` | 按 score 分组 count | 各 score 值均出现（0 也要） |
| `annotatorCounts` | 按 annotator 分组 count | — |

> passRate/rejectRate 的分母是数据库中该数据集下**全部 review 记录的总数**（含 approve + reject + needs_fix），不是 reviewed 状态的任务数。review 总数为 0 时返回 0 而非除零错误。

---

#### GET /api/exports/reviewed-jsonl

`GET /api/exports/reviewed-jsonl?datasetId=xxx`

**权限: admin only**（非 admin → 403 `{ error: "Forbidden" }`）

Response:
- Content-Type: `application/x-ndjson`
- Content-Disposition: `attachment; filename="labelops-{datasetId}-reviewed.jsonl"`
- 返回纯文本，每行一个 JSON 对象

每行字段:
```json
{
  "input": string,
  "referenceAnswer": string,
  "modelAnswer": string,
  "score": number | null,
  "annotationComment": string,
  "reviewDecision": string,
  "reviewComment": string
}
```

**导出规则（重要）:**
- 只导出该数据集中 `status === "reviewed"` 的任务
- `score` / `annotationComment` 取自该任务的 **latestAnnotation**（按 createdAt 降序取第一条）
- `reviewDecision` / `reviewComment` 取自该任务的 **latestReview**（按 createdAt 降序取第一条）
- 无标注/复审时 score=null，comment 为空字符串

---

## 7. 前端集成方案

### 当前状态

前端基于 `mockData.ts` 的 `createMockLabelOpsService()` 运行，数据全在内存中。

### 改造方案

**方式选择：不修改前端组件 JSX，只换数据层。**

1. **`labelopsApi.ts`** — 已有完整的 `httpLabelOpsApi` 实现，使用 `VITE_LABEL_OPS_API_URL` 环境变量。需补充：
   - `createDataset(input)` → `POST /api/datasets`
   - `deleteDataset(id)` → `DELETE /api/datasets/:id`
   - `importTasks(datasetId, jsonlText)` → `POST /api/tasks/import-jsonl`
   - `getTaskDetail(id)` → `GET /api/tasks/:id`
   - `getDashboardStats(datasetId?)` → `GET /api/stats/dashboard`
   - 自动注入 `X-User-Role` 和 `X-Username` 请求头

2. **`labelopsService.ts`** — 新增 `createHttpLabelOpsService()`，内部调用 `httpLabelOpsApi`，接口签名与 `LabelOpsService` 保持一致

3. **`App.tsx`** — 根据环境变量切换：`VITE_USE_MOCK === 'true'` 时用 mock，否则用 HTTP Service

4. **`vite.config.ts`** — 添加 proxy: `/api → http://localhost:3000`

5. **`mockData.ts`** — 保留，用作 seed 数据参照

---

## 8. 测试策略

### JSONL 导入校验测试
- 合法 JSONL 每行含 input → 成功导入 (201)
- 全部行无效 → 返回 400，包含 errors 列表
- 部分行无效 → 返回 200，包含 { imported, errors }
- 缺少 input 字段 → 报告具体行号
- 非 JSON 行 → 报告具体行号
- 空内容 → 返回 400 `{ error: "导入内容为空" }`

### 标注状态流转测试
- 标注 unlabeled 任务 → status 变成 labeled，返回 task 新状态
- 标注已 labeled 任务 → 返回 400
- annotator 从 X-Username 取，不从 body 取

### 复审状态流转测试
- approve → reviewed
- reject → rejected
- needs_fix → unlabeled
- reviewer 从 X-Username 取，不从 body 取

### 导出测试
- 导出 reviewed 数据 → 字段正确，使用 latestAnnotation/latestReview
- 空结果 → 返回空字符串
- Content-Type: application/x-ndjson

---

## 9. Docker 部署方案

### 构建策略：单容器部署

Express 同时提供 API 和前端静态文件服务。

**多阶段构建：**
1. Stage 1: 编译前端 (vite build → dist/)
2. Stage 2: 安装后端依赖 + 编译 TypeScript
3. Stage 3: 合并产物，安装生产依赖，暴露 3000 端口

### docker-compose

```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=file:./data/labelops.db
    volumes:
      - labelops-data:/app/backend/data

volumes:
  labelops-data:
```

### 启动流程

1. `docker compose up`
2. 容器入口执行: `prisma migrate deploy` → `seed`（如库空）→ `node dist/index.js`
3. 访问 `http://localhost:3000`

---

## 10. 配置清单（.env.example）

```env
# Database
DATABASE_URL=file:./data/labelops.db

# Server
PORT=3000
NODE_ENV=development

# Frontend
VITE_LABEL_OPS_API_URL=/api
VITE_USE_MOCK=false
```

---

## 11. 后端服务层职责

| 文件 | 职责 | 是否改 task 状态 |
|------|------|-----------------|
| `dataset.service.ts` | 数据集 CRUD | 否 |
| `task.service.ts` | 任务查询、搜索、详情（TaskRow 组装） | 否 |
| `task-workflow.service.ts` | **状态流转核心** — 标注/复审的事务逻辑 | **是** |
| `annotation.service.ts` | 查询标注记录 | 否（流转调用 task-workflow） |
| `review.service.ts` | 查询复审记录 | 否（流转调用 task-workflow） |
| `stats.service.ts` | 质检统计计算 | 否 |

> 状态流转集中在 `task-workflow.service.ts`，避免 `annotation.service` 和 `review.service` 各自修改 task 状态造成逻辑分散。

---

## 12. 开发执行流程（Codex 实施路线图）

### 核心原则（顺序不可逆）

本项目的实施遵循以下 4 步核心流程：
```
① 先写规格（Spec）→ ② 再选开源方案 → ③ 再做差距分析 → ④ 最后开发缺失能力
```

**① ~ ③ 已由 Claude Code（产品经理阶段）完成。**
**④ 开发缺失能力由 Codex（实施阶段）按以下路线图执行。**

### 路线图概览

```
Phase A: 后端基础设施 ──────────────────────┐
  package.json → Prisma → DB → Middleware → │
  Express 入口                                │
                                             ▼
Phase B: 后端业务逻辑 ──────────────────────┐
  Zod Schema → Service → Router → Seed      │
                                             ▼
Phase C: 前端集成 ──────────────────────────┐
  API补充 → HTTP Service → Proxy → 切换开关  │
                                             ▼
Phase D: 测试 + Docker + 交付 ─────────────┐
  后端测试 → Docker验证 → handoff交接包      │
```

### Phase A: 后端基础设施（G1~G4）

**目标**: Express 服务启动，数据库连接正常，请求/错误链路跑通。

**实施顺序（严格按此顺序）:**

| 步骤 | 文件 | 说明 |
|------|------|------|
| A1 | `backend/package.json` | 声明依赖: express, @types/express, prisma, @prisma/client, zod, cors, tsx, vitest, supertest, @types/supertest |
| A2 | `backend/tsconfig.json` | TypeScript 配置（target ES2022, module NodeNext, strict true） |
| A3 | `backend/prisma/schema.prisma` | ✅ 已有，直接 `npx prisma migrate dev --name init` 生成 migration |
| A4 | `backend/src/db.ts` | Prisma 客户端单例（全局复用，避免热重载创建多个实例） |
| A5 | `backend/src/middleware/error-handler.ts` | 统一错误格式 `{ error: string, details?: unknown }` + 自定义 AppError 类 |
| A6 | `backend/src/middleware/role-guard.ts` | 从 `X-User-Role` / `X-Username` 解析身份，附加到 `req.user`；提供 `requireRole()` 中间件工厂 |
| A7 | `backend/src/index.ts` | Express 入口：注册中间件(cors, json, role-guard, error-handler) + 挂载路由 + 监听端口 |

**完成标志**: `npm run dev` 启动，`curl http://localhost:3000/api/datasets` 返回 `[]`

**关键代码示例 — index.ts 骨架:**

```typescript
import express from 'express';
import cors from 'cors';
import { errorHandler } from './middleware/error-handler';
import { datasetRouter } from './routers/datasets';
// ... 其他 router 导入

const app = express();
app.use(cors());
app.use(express.json());

// API 路由
app.use('/api/datasets', datasetRouter);
// ... 其他路由注册

// 前端静态文件（生产模式）
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../../frontend/dist')));
}

// 错误处理（最后一个 middleware）
app.use(errorHandler);

app.listen(PORT, () => console.log(`LabelOps API running on :${PORT}`));
```

### Phase B: 后端业务逻辑（G5~G7）

**目标**: 所有 12 个 API 端点完整实现，种子数据写入，端到端可调用。

**实施顺序（严格按此顺序):**

| 步骤 | 文件 | 说明 |
|------|------|------|
| B1 | `src/schemas/dataset.schema.ts` | Zod: `createDatasetSchema`（name 必填非空）|
| B2 | `src/schemas/task.schema.ts` | Zod: `importJsonlSchema`、`taskQuerySchema` |
| B3 | `src/schemas/annotation.schema.ts` | Zod: `submitAnnotationSchema`（score ∈ [-1,0,1]）|
| B4 | `src/schemas/review.schema.ts` | Zod: `submitReviewSchema`（decision ∈ [approve,reject,needs_fix]）|
| B5 | `src/services/dataset.service.ts` | list/create/delete + taskCount 计算 |
| B6 | `src/services/task.service.ts` | 任务列表（筛选+keyword+分页）、任务详情（含 annotations/reviews/latest） |
| B7 | `src/services/task-workflow.service.ts` | **核心**: `annotateTask()` + `reviewTask()`，均使用 Prisma $transaction |
| B8 | `src/services/annotation.service.ts` | 按 taskId 查询标注（降序排列） |
| B9 | `src/services/review.service.ts` | 按 taskId 查询复审（降序排列） |
| B10 | `src/services/stats.service.ts` | 质检统计（passRate 分母=review 总数） |
| B11 | `src/routers/datasets.ts` | GET list + POST create + DELETE/:id |
| B12 | `src/routers/tasks.ts` | GET list + GET /:id + POST import-jsonl |
| B13 | `src/routers/annotations.ts` | GET list + POST create（annotator 从 X-Username 读）|
| B14 | `src/routers/reviews.ts` | GET list + POST create（reviewer 从 X-Username 读）|
| B15 | `src/routers/stats.ts` | GET dashboard 统计 |
| B16 | `src/routers/exports.ts` | GET reviewed-jsonl（Content-Type: application/x-ndjson）|
| B17 | 更新 `src/index.ts` | 注册所有 router |
| B18 | 执行 seed | `npx tsx scripts/seed.ts` |

**事务实现要点 — task-workflow.service.ts:**

```typescript
// 标注事务
async annotateTask(taskId: string, data: { annotator, score, comment }) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.task.findUniqueOrThrow({ where: { id: taskId } });
    if (task.status !== 'unlabeled') throw new AppError(400, '只能标注 unlabeled 状态的任务');
    const annotation = await tx.annotation.create({ data: { taskId, ...data } });
    const updated = await tx.task.update({
      where: { id: taskId },
      data: { status: 'labeled' }
    });
    return { annotation, task: { id: updated.id, status: updated.status, updatedAt: updated.updatedAt } };
  });
}

// 复审事务
async reviewTask(taskId: string, data: { reviewer, decision, comment }) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.task.findUniqueOrThrow({ where: { id: taskId } });
    if (task.status !== 'labeled') throw new AppError(400, '只能复审 labeled 状态的任务');
    const statusMap = { approve: 'reviewed', reject: 'rejected', needs_fix: 'unlabeled' };
    const review = await tx.review.create({ data: { taskId, ...data } });
    const updated = await tx.task.update({
      where: { id: taskId },
      data: { status: statusMap[data.decision] }
    });
    return { review, task: { id: updated.id, status: updated.status, updatedAt: updated.updatedAt } };
  });
}
```

**role-guard 使用方式:**

```typescript
// datasets router — 仅 admin
router.post('/', requireRole('admin'), handler);
router.delete('/:id', requireRole('admin'), handler);

// tasks router — JSONL 导入仅 admin
router.post('/import-jsonl', requireRole('admin'), handler);

// annotations router — 仅 annotator（+ admin 备用）
router.post('/', requireRole('annotator'), async (req, res, next) => {
  try {
    const annotator = req.user!.username; // 从 X-Username 来，不从 body 读
    // ...
  } catch (e) { next(e); }
});

// reviews router — 仅 reviewer（+ admin 备用）
router.post('/', requireRole('reviewer'), async (req, res, next) => {
  try {
    const reviewer = req.user!.username; // 从 X-Username 来，不从 body 读
    // ...
  } catch (e) { next(e); }
});

// exports router — 仅 admin
router.get('/reviewed-jsonl', requireRole('admin'), handler);
```

**完成标志**: 使用 curl/Postman 验证所有 API 端点返回正确数据

### Phase C: 前端集成（G9~G12）

**目标**: 前端从 Mock 数据切换到真实后端 API，全流程可操作。

| 步骤 | 文件 | 改动 |
|------|------|------|
| C1 | `frontend/src/api/labelopsApi.ts` | 补充 5 个新方法；`requestJson` 中注入 X-User-Role / X-Username |
| C2 | `frontend/src/services/labelopsService.ts` | 新增 `createHttpLabelOpsService()`，内部调用 `httpLabelOpsApi` |
| C3 | `frontend/vite.config.ts` | `server.proxy['/api'] = 'http://localhost:3000'` |
| C4 | `frontend/src/App.tsx` | 从 `role` state 和当前用户映射中获取 X-User-Role / X-Username，传递给 api 层 |

**关键细节 — labelopsApi.ts 请求头注入:**

```typescript
// requestJson 改造：接受可选的 role/username 参数，或从模块级变量读取
let currentRole = 'admin';
let currentUsername = 'super_admin';

export function setCredentials(role: string, username: string) {
  currentRole = role;
  currentUsername = username;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'X-User-Role': currentRole,
      'X-Username': currentUsername,
      ...init?.headers
    },
    ...init
  });
  // ...
}
```

**完成标志**: 前端页面可创建数据集、导入 JSONL、标注、复审、导出，数据持久化到 SQLite

### Phase D: 测试 + Docker + 验证（G8 + G13~G17）

**目标**: 后端测试通过，Docker 构建成功，handoff 交接包生成。

| 步骤 | 文件 | 说明 |
|------|------|------|
| D1 | `backend/tests/setup.ts` | 测试用 SQLite 数据库初始化 + 清理 |
| D2 | `backend/tests/test-import.ts` | JSONL 导入测试（合法/部分无效/全部无效/空内容） |
| D3 | `backend/tests/test-annotation.ts` | 标注测试（正常流转/非法状态/身份来源） |
| D4 | `backend/tests/test-review.ts` | 复审测试（approve/reject/needs_fix/非法状态） |
| D5 | `backend/tests/test-export.ts` | 导出测试（字段正确/latest 语义/空结果） |
| D6 | `backend/package.json` | 补充 `test` script: `vitest run` |
| D7 | Docker 验证 | `docker compose up --build` 完整启动 |
| D8 | `handoff/PRODUCTIZATION-HANDOFF.md` | 产品化交接包 |
| D9 | `handoff/IMPLEMENTATION-SUMMARY.md` | 实现摘要 |
| D10 | `handoff/VERIFICATION-REPORT.md` | 验证报告 |

**完成标志**: `npm test` 全部通过，`docker compose up` 可运行，交接包完整

---

*文档结束 — v1.3 已统一权限规则、补充 403 响应、细化搜索/排序/统计边界*
