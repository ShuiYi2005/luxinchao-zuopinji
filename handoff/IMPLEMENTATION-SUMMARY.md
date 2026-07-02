# LabelOps Studio 实现摘要

## 一句话说明

LabelOps Studio 是一个面向 AI 数据标注与质检流程的全栈 Demo/MVP，覆盖 Admin、Annotator、Reviewer 三个角色，从数据集创建、JSONL 导入、任务标注、复审到 reviewed JSONL 导出形成闭环。

## 当前交付状态

当前版本不是只有 specs/docs，核心功能代码已经落地，并且具备本地启动、Docker 启动、自动化测试和核心 HTTP 验收链路。

可作为面试 Demo 提交的范围：

- 前端：React + Vite + TypeScript。
- 后端：Express + Prisma + SQLite。
- 角色：Admin / Annotator / Reviewer 可在页面顶部切换。
- 数据：setup/verify 会初始化 SQLite 和 seed 数据。
- 交付：根目录提供 `npm run setup`、`npm run dev`、`npm run verify`，Docker 提供 `docker compose up -d --build`。

## 已实现功能

Admin：

1. 数据集列表、创建、删除。
2. JSONL textarea 导入，支持导入成功数和错误行展示。
3. 任务中心列表、状态筛选、关键词搜索、可展开高级筛选。
4. 高级筛选支持数据集、负责人、最新分数、复审决策。
5. 质量统计面板。
6. reviewed JSONL 预览和下载。

Annotator：

1. 查看未标注任务队列。
2. 查看 `input`、`referenceAnswer`、`modelAnswer`。
3. 提交 `-1 / 0 / 1` 评分和 comment。
4. 提交后任务进入 `labeled`，工作台进入下一条。
5. 支持标注快捷键。

Reviewer：

1. 查看待复审任务队列。
2. 查看任务内容和最新标注结果。
3. 提交 `approve / reject / needs_fix` 和 review comment。
4. `approve` 后进入 `reviewed`，`reject` 后进入 `rejected`，`needs_fix` 后回流 `unlabeled`。

后端：

- `GET/POST/DELETE /api/datasets`
- `GET /api/tasks`
- `GET /api/tasks/:id`
- `POST /api/tasks/import-jsonl`
- `GET/POST /api/annotations`
- `GET/POST /api/reviews`
- `GET /api/stats/dashboard`
- `GET /api/exports/reviewed-jsonl`

## 交付闭环补齐

本阶段没有推翻原有业务实现，重点补齐可交付性：

- 根目录一键命令：`setup`、`dev`、`verify`。
- 本地 env 自动生成：`backend/.env`、`frontend/.env`。
- SQLite migration 与 seed 自动执行。
- Windows/Node 24 下 Prisma 首次迁移 fallback：`scripts/migrate-local.ts`。
- dev 自动避让被占用的前端端口。
- verify 自动启动隔离生产服务跑真实 HTTP 核心链路。
- Docker 单容器打包、启动、健康检查。
- Admin 原生 `prompt/alert/confirm` 已替换为正式 modal。
- 任务中心“高级筛选”已变为真实可展开筛选面板。
- 移动端 390px 页面级横向溢出已修复，表格在内部滚动。
- handoff 交接包补齐入口文档、需求对照表、演示脚本、验证报告和产品化说明。

## 核心文件索引

前端：

- `frontend/src/App.tsx`：角色切换、页面框架、数据刷新。
- `frontend/src/components/AdminViews.tsx`：Admin 仪表盘、数据集、任务中心、统计、导出、modal。
- `frontend/src/components/AnnotatorViews.tsx`：标注工作台和快捷键。
- `frontend/src/components/ReviewerViews.tsx`：复审工作台。
- `frontend/src/services/labelopsService.ts`：前端服务边界，真实 API 与测试 mock。
- `frontend/src/api/labelopsApi.ts`：HTTP API 客户端和请求头身份。
- `frontend/src/styles.css`：响应式布局、modal、筛选面板、表格滚动。

后端：

- `backend/src/app.ts`：Express app 与路由注册。
- `backend/src/routers/*.ts`：API 路由。
- `backend/src/services/*.ts`：业务逻辑、状态流转、导入、导出、统计。
- `backend/src/services/task-workflow.service.ts`：标注/复审事务与状态机。
- `backend/src/middleware/role-guard.ts`：`X-User-Role` / `X-Username` 权限识别。
- `backend/prisma/schema.prisma`：Dataset、Task、Annotation、Review 数据模型。

交付：

- `README.md`：根目录快速启动说明。
- `scripts/setup.ps1`：依赖、env、migration、seed。
- `scripts/dev.ps1`：本地前后端开发启动。
- `scripts/verify.ps1`：测试、构建、数据库准备、真实 HTTP smoke flow。
- `Dockerfile`、`docker-compose.yml`、`scripts/start.sh`：Docker 部署。
- `handoff/HANDOFF-README.md`：交接包入口。
- `handoff/REQUIREMENT-CHECKLIST.md`：需求逐项对照。
- `handoff/DEMO-SCRIPT.md`：面试演示脚本。

## 验证摘要

最近一次完整验证：

- `npm run verify`：通过。
- 后端 Vitest：5 个测试文件，18 个测试通过。
- 前端 Vitest：4 个测试文件，13 个测试通过。
- 前端 build：通过。
- 后端 build：通过。
- HTTP smoke flow：通过。
- Docker 容器：`labelops-studio-app` healthy。

详见 `handoff/VERIFICATION-REPORT.md`。
