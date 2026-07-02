# LabelOps Studio — 差距分析（Gap Analysis）

> 版本: v1.0
> 日期: 2026-06-29
> 分析: 当前 State（前端 Mock） → 目标 State（全栈可运行）

---

## 一、现状总结（Current State）

### 已完成
- 前端完整页面（3 角色 × 各自视图）
- 前端 domain 类型定义
- 前端 API 契约层（`labelopsApi.ts`）
- 前端业务服务层（`labelopsService.ts`），基于 Mock 数据
- 前端测试（3 个测试文件）
- 前端 Mock 数据（3 数据集、22 任务、标注、复审）
- 前端样式系统（~700 行 CSS）

### 技术栈
- React 19 + TypeScript 5.7 + Vite 6 + Plain CSS + lucide-react
- Vitest + Testing Library（前端测试）

---

## 二、目标状态（Target State）

### 新增后端
- Express + TypeScript 后端服务
- Prisma + SQLite 数据库
- Zod 输入校验
- 12 个 API 端点完整实现
- 后端测试覆盖

### 前端改动
- 数据层从 Mock 切换到真实 API
- 身份信息通过请求头传递
- 补充新增 API 方法的调用

### 基建
- Docker 容器化
- 一键启动脚本
- 完整项目文档

---

## 三、差距清单

### 3.1 后端 - 完全缺失（需从零构建）

| # | 模块 | 缺失内容 | 实现参考 | 预估文件数 |
|---|------|---------|---------|-----------|
| G1 | 项目初始化 | package.json, tsconfig.json, 依赖安装 | `backend/package.json` 模板 | 2 |
| G2 | Prisma 数据层 | schema.prisma, 客户端单例, migration | 已有 `backend/prisma/schema.prisma` | 3 |
| G3 | Express 入口 | 中间件注册, CORS, 静态文件 serve, 路由挂载 | — | 1 |
| G4 | 中间件 | `error-handler.ts`（统一错误格式）、`role-guard.ts`（身份解析） | 设计文档 §4 | 2 |
| G5 | Zod Schema | dataset/task/annotation/review 校验（含 status/decision/score 合法值检查） | 设计文档 §5 + specs/schemas/ | 4 |
| G6 | 业务 Service | dataset/task/task-workflow/annotation/review/stats 6 个 service | 设计文档 §5/§11 | 6 |
| G7 | 路由 Router | datasets/tasks/annotations/reviews/stats/exports 6 个 router | 设计文档 §6 | 6 |
| G8 | 后端测试 | setup.ts + 4 个测试文件（import/annotation/review/export） | 设计文档 §8 + TESTING.md | 5 |

**合计缺失: ~29 个文件**

### 3.2 前端 - 需要修改

| # | 文件 | 当前行为 | 目标行为 | 改动量 |
|---|------|---------|---------|-------|
| G9 | `labelopsApi.ts` | 只有 7 个方法 | 补充 createDataset/deleteDataset/importTasks/getTaskDetail/getDashboardStats + 注入 X-User-Role/X-Username | +5 方法 + 请求头 |
| G10 | `labelopsService.ts` | 只有 `createMockLabelOpsService()` | 新增 `createHttpLabelOpsService()`，接口签名不变 | +1 factory |
| G11 | `App.tsx` | 硬编码 mock service | 环境变量切换 mock/HTTP + 传递 role/username | 少量修改 |
| G12 | `vite.config.ts` | 无 proxy | 添加 `/api → http://localhost:3000` proxy | +5 行 |

### 3.3 基建 - 已有/待创建

| # | 文件 | 状态 |
|---|------|------|
| G13 | Dockerfile / docker-compose.yml / .dockerignore | ✅ 已有，待验证 |
| G14 | scripts/seed.ts | ✅ 已有 |
| G15 | scripts/start.sh  | ✅ 已有 |
| G16 | .env.example / .gitignore | ✅ 已有 |
| G17 | docs/ 全套文档 | ✅ 已有（10 个文件） |

---

## 四、实现顺序建议（Codex 实施路线图）

按依赖关系分 4 个阶段，每个阶段有明确的 "完成标志"：

### Phase A: 后端基础设施（G1~G4）
```
backend/package.json + tsconfig.json
  → backend/prisma/schema.prisma + migration
  → backend/src/db.ts (Prisma 客户端)
  → backend/src/middleware/ (error-handler + role-guard)
  → backend/src/index.ts (Express 入口)
```
**验证**: `npm run dev` 可启动，`curl localhost:3000/api/datasets` 返回空数组

### Phase B: 后端业务逻辑（G5~G7）
```
backend/src/schemas/ (4 个 Zod schema)
  → backend/src/services/ (6 个 service)
  → backend/src/routers/ (6 个 router，注册到 index.ts)
  → scripts/seed.ts 执行写入种子数据
```
**验证**: 所有 API 端点可调用，返回预期数据

### Phase C: 前端集成（G9~G12）
```
frontend/src/api/labelopsApi.ts (补充方法 + 请求头)
  → frontend/src/services/labelopsService.ts (新增 HTTP Service)
  → frontend/vite.config.ts (添加 proxy)
  → frontend/src/App.tsx (环境变量切换)
```
**验证**: 前端页面显示真实数据库数据，标注/复审/导出全流程可用

### Phase D: 测试 + Docker + 验证（G8 + G13~G17）
```
backend/tests/ (4 个测试文件)
  → Docker 构建验证
  → 可迁移性验证
  → 生成 handoff/ 交接包
```
**验证**: `npm test` 全部通过，`docker compose up` 可完整运行

---

## 五、风险识别

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| 前端组件对 Mock 数据耦合较深 | 切换 HTTP 时组件可能未正确响应异步请求 | 保持 `LabelOpsService` 接口签名不变，组件只依赖接口不依赖实现 |
| SQLite 并发性能 | 多用户并发标注可能锁库 | SQLite WAL 模式 + Prisma 连接池；当前 Demo 场景无高并发需求 |
| 前端原有测试依赖 Mock | HTTP Service 切换后测试需要 mock 网络层 | `createHttpLabelOpsService` 设计为可注入 fetch 实现，测试时传入 mock fetch |
| 种子数据 UUID | 前端的 mockData 使用自定义 ID（`ds-cx`、`task-001`），Prisma 默认 UUID | seed.ts 已保持相同 ID 格式，兼容前端现有代码 |
