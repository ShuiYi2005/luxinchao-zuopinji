# LabelOps Studio 需求对照表

本表对照原始面试题/需求图片和当前项目实现，方便陌生开发者、面试官和后续产品化阶段逐项验收。

状态说明：

- 已完成：当前 Demo/MVP 已实现并可验证。
- 部分完成：核心能力可用，但生产化仍建议增强。
- 不适用：当前题目或 Demo 边界内不要求。
- 后续优化：不阻塞 Demo，但建议产品化阶段补齐。

| 要求项 | 当前实现情况 | 对应页面或 API | 对应核心文件 | 验证方式 | 状态 |
| --- | --- | --- | --- | --- | --- |
| 技术栈：React + TypeScript | 前端使用 React、Vite、TypeScript | 前端页面 | `frontend/package.json`、`frontend/src/App.tsx` | `npm run verify` 中前端测试和 build | 已完成 |
| 技术栈：Node.js + Express | 后端使用 Express API | `/api/*` | `backend/src/app.ts`、`backend/src/routers/*.ts` | `npm run verify` 中后端测试和 HTTP smoke | 已完成 |
| 技术栈：SQLite/PostgreSQL | 当前使用 SQLite + Prisma；PostgreSQL 为后续可迁移方向 | Prisma datasource | `backend/prisma/schema.prisma`、`backend/src/db.ts` | setup/verify migration 和 seed | 已完成 |
| Dataset 模型 | 包含 id、name、description、createdAt、taskCount | `GET /api/datasets` | `backend/prisma/schema.prisma`、`frontend/src/types/domain.ts` | API 返回和数据集页面 | 已完成 |
| Task 模型 | 包含 datasetId、input、referenceAnswer、modelAnswer、status、assignedTo、createdAt、updatedAt | `GET /api/tasks` | `backend/prisma/schema.prisma`、`backend/src/services/task.service.ts` | 任务中心、HTTP smoke | 已完成 |
| Annotation 模型 | 包含 taskId、annotator、score、comment、createdAt | `GET/POST /api/annotations` | `backend/prisma/schema.prisma`、`backend/src/services/annotation.service.ts` | 后端测试 `test-annotation.ts` | 已完成 |
| Review 模型 | 包含 taskId、reviewer、decision、comment、createdAt | `GET/POST /api/reviews` | `backend/prisma/schema.prisma`、`backend/src/services/review.service.ts` | 后端测试 `test-review.ts` | 已完成 |
| 数据集管理 | Admin 可创建、查看列表、删除；删除会级联关联任务/标注/复审，确认弹窗展示关联任务数 | Admin 数据集管理；`GET/POST/DELETE /api/datasets` | `frontend/src/components/AdminViews.tsx`、`backend/src/services/dataset.service.ts` | 页面手测、HTTP smoke、前端 `AdminViews.test.tsx` | 已完成 |
| JSONL 导入 | Admin 可在正式 modal 中粘贴 JSONL；支持合法行导入、错误行展示和待导入行数提示 | Admin 数据集管理；`POST /api/tasks/import-jsonl` | `AdminViews.tsx`、`task.service.ts`、`labelopsService.ts` | 页面手测、后端 `test-import.ts`、HTTP smoke | 已完成 |
| 任务列表 | Admin 可查看任务列表、状态、最新分数、复审决策和更新时间；无匹配数据时显示空态 | Admin 任务中心；`GET /api/tasks` | `AdminViews.tsx`、`task.service.ts` | 页面手测、后端 `test-tasks.ts`、前端 `AdminViews.test.tsx` | 已完成 |
| 状态筛选 | Admin 支持任务状态筛选 | Admin 任务中心 | `AdminViews.tsx` | 页面手测 | 已完成 |
| 关键词搜索 | 支持搜索 input、modelAnswer、annotation comment，并纳入 review comment 等前端扩展字段 | Admin 任务中心；`GET /api/tasks?keyword=` | `AdminViews.tsx`、`task.service.ts` | 页面手测、后端 `test-tasks.ts` | 已完成 |
| 高级筛选 | 可展开筛选面板，支持数据集、负责人、最新分数、复审决策 | Admin 任务中心 | `AdminViews.tsx`、`styles.css` | 页面手测 | 已完成 |
| 标注流程 | Annotator 查看未标注任务，提交 `-1/0/1` 和 comment，提交成功有 toast 反馈 | Annotator 工作台；`POST /api/annotations` | `AnnotatorViews.tsx`、`annotation.service.ts`、`task-workflow.service.ts` | 页面手测、后端 `test-annotation.ts` | 已完成 |
| 标注任务限制 | 后端只允许标注 `unlabeled` 任务 | `POST /api/annotations` | `backend/src/services/task-workflow.service.ts` | 后端测试 | 已完成 |
| 标注后状态流转 | 标注成功后 Task 状态变为 `labeled` | `POST /api/annotations` | `task-workflow.service.ts` | HTTP smoke、后端测试 | 已完成 |
| 标注快捷键 | Annotator 工作台支持快捷键辅助评分/提交 | Annotator 工作台 | `frontend/src/components/AnnotatorViews.tsx` | 页面手测 | 已完成 |
| 复审流程 | Reviewer 查看待复审任务，提交 decision 和 comment，提交成功有 toast 反馈 | Reviewer 工作台；`POST /api/reviews` | `ReviewerViews.tsx`、`review.service.ts`、`task-workflow.service.ts` | 页面手测、后端 `test-review.ts` | 已完成 |
| 复审任务限制 | 后端只允许复审 `labeled` 任务 | `POST /api/reviews` | `task-workflow.service.ts` | 后端测试 | 已完成 |
| approve 状态流转 | `approve` 后 Task 状态变为 `reviewed` | Reviewer 工作台；`POST /api/reviews` | `task-workflow.service.ts` | HTTP smoke、后端测试 | 已完成 |
| reject 状态流转 | `reject` 后 Task 状态变为 `rejected` | Reviewer 工作台；`POST /api/reviews` | `task-workflow.service.ts` | 后端测试 | 已完成 |
| needs_fix 回流 | `needs_fix` 后 Task 状态回到 `unlabeled`，重新进入标注流程 | Reviewer 工作台；`POST /api/reviews` | `task-workflow.service.ts` | 后端测试、前端队列逻辑 | 已完成 |
| 统计面板 | Admin 可查看总任务、状态分布、平均分、通过率、拒绝率等，统计卡片不再展示假趋势 | Admin 仪表盘/质检统计；`GET /api/stats/dashboard` | `AdminViews.tsx`、`stats.service.ts`、`Charts.tsx` | 页面手测、前端 `AdminViews.test.tsx` | 已完成 |
| 示例趋势说明 | 趋势图当前为示例趋势，已在页面明确标注，避免误认为真实历史数据 | Admin 仪表盘 | `Charts.tsx` | 人工检查 | 已完成 |
| reviewed JSONL 导出 | 仅导出 `reviewed` 任务，包含 input/reference/model/score/comment/review decision；下载有 toast 反馈 | Admin 导出中心；`GET /api/exports/reviewed-jsonl` | `AdminViews.tsx`、`export.service.ts`、`labelopsService.ts` | 页面手测、HTTP smoke、后端 `test-export.ts` | 已完成 |
| 三角色协作 | Admin 导入 -> Annotator 标注 -> Reviewer 复审 -> Admin 导出可跑通 | 前端三角色页面；多个 API | `App.tsx`、三类 Views、后端 services | 页面手测、HTTP smoke | 已完成 |
| 权限控制 | 后端通过 `X-User-Role` 和 `X-Username` 做 demo 权限判断 | 所有受保护 API | `role-guard.ts`、各 router | 后端测试和 HTTP smoke | 已完成 |
| Demo 角色切换说明 | 页面顶部标注 `Demo 身份模拟`，角色选择会持久化最近选择 | 顶部角色切换 | `App.tsx`、`labelopsApi.ts` | 前端 `App.test.tsx` | 已完成 |
| 生产登录鉴权 | 当前无登录页，角色切换属于 Demo 身份模拟 | 顶部角色切换 | `App.tsx`、`labelopsApi.ts` | 人工检查 | 后续优化 |
| Docker 一键启动 | `docker compose up -d --build` 可构建并启动单容器 | `http://localhost:3000` | `Dockerfile`、`docker-compose.yml`、`scripts/start.sh` | `docker ps` 显示 healthy | 已完成 |
| Docker 健康检查 | 容器健康检查访问 `/api/datasets` | Docker healthcheck | `docker-compose.yml`、`Dockerfile` | `docker ps` / Docker Desktop | 已完成 |
| 一键 setup | 根目录 `npm run setup` 安装依赖、生成 env、migration、seed | PowerShell 脚本 | `scripts/setup.ps1` | 手动执行或验证报告 | 已完成 |
| 一键 dev | 根目录 `npm run dev` 启动本地后端和前端，前端端口可避让 | PowerShell 脚本 | `scripts/dev.ps1` | 手动执行或验证报告 | 已完成 |
| 一键 verify | 根目录 `npm run verify` 覆盖测试、构建和 HTTP smoke | PowerShell 脚本 | `scripts/verify.ps1` | 最近一次执行通过 | 已完成 |
| 测试覆盖 | 后端 18 个测试；前端 18 个测试 | Vitest | `backend/tests/*`、`frontend/src/*.test.ts`、`frontend/src/**/*.test.tsx` | `npm run verify` | 已完成 |
| README | 根目录说明 setup/dev/verify/Docker/角色/排错 | 文档 | `README.md` | 人工阅读 | 已完成 |
| 交接包 | 包含入口、摘要、验证报告、产品化交接、需求对照、演示脚本 | handoff 目录 | `handoff/*.md` | 人工阅读 | 已完成 |
| 移动端/窄屏 | 页面级 390px 无横向溢出，表格内部滚动 | 前端页面 | `styles.css` | 页面手测 | 已完成 |
| 导入文件上传 | 当前支持 textarea JSONL，不支持文件选择上传 | Admin 导入 modal | `AdminViews.tsx` | 人工检查 | 后续优化 |
| 真实历史趋势 | 当前趋势图为示例图，未接入历史快照 | Admin 仪表盘 | `Charts.tsx` | 人工检查 | 后续优化 |

## 验收建议

面试验收优先看：

1. `npm run verify` 通过。
2. Docker 容器 `labelops-studio-app` healthy。
3. 按 `handoff/DEMO-SCRIPT.md` 跑一遍三角色协作。
4. 对照本表确认原始题目要求均已覆盖。
