# LabelOps Studio — Spec 包清单

> 本文件为 Codex（实施者）的入口文档。
> 实施前请按顺序阅读以下所有 spec 文件。

---

## 阅读顺序

| # | 文件 | 内容 | 必读 |
|---|------|------|------|
| **0** | **`specs/designs/backend-foundation-contract.md`** | **统一后端基础契约 — 三个并行子任务的共同事实源** | **🔴 最高优先级** |
| 1 | `specs/designs/labelops-studio-architecture.md` | 完整技术设计（架构/API/数据模型/权限/状态机/开发执行流程） | **必读** |
| 2 | `specs/designs/gap-analysis.md` | 差距分析（Current State → Target State，实施路线图） | **必读** |
| 3 | `specs/schemas/domain.types.ts` | 领域类型定义（TypeScript Interface，事实源） | **必读** |
| 4 | `specs/schemas/api.types.ts` | API 请求/响应类型 | **必读** |
| 5 | `specs/tools/labelops-api.yaml` | API 接口契约（OpenAPI 格式） | **必读** |
| 6 | `backend/prisma/schema.prisma` | Prisma 数据模型（含索引） | **必读** |
| 7 | `docs/RULES.md` | 强制规则（不可违反） | **必读** |
| 8 | `docs/CODE-STANDARD.md` | 代码质量标准 | **必读** |
| 9 | `docs/TESTING.md` | 测试规范 | 参考 |
| 10 | `docs/CONFIG.md` | 配置治理规范 | 参考 |
| 11 | `docs/DATA-LIFECYCLE.md` | 数据生命周期规范 | 参考 |
| 12 | `docs/AGENTS.md` | Claude Code 开发原则（含约束清单） | 参考 |
| **13** | **`specs/designs/docker-deployment-design.md`** | **Docker 部署方案设计（Step 6A/B/C）** | **🔴 实施必读** |

> ⚠️ **如果任何文件与 `backend-foundation-contract.md` 冲突，以后者为准。**

---

## Codex 部署实施入口

**→ 先读**: `specs/designs/codex-deployment-prompt.md`

该文件是 Docker 部署实施的完整提示词，包含 10 步严格顺序、每个文件的改动细节、验证命令和完成标准。实施时直接按该文件逐条执行。

---

## 🔴 最高优先级：统一后端基础契约

### 文件
`specs/designs/backend-foundation-contract.md`

### 覆盖范围
- 12 个 API 路由事实源（§1）
- 统一权限规则 + 角色矩阵（§2）
- 统一错误格式 + 4 种 HTTP 状态码（§3）
- 统一状态机（4 条合法流转，§4）
- 统一事务规则（§5）
- 统一查询语义 + latest 排序规则（§6）
- 统一导入语义 + 3 种响应（§7）
- 统一统计口径 + 边界情况（§8）
- 统一导出语义 + Content-Disposition（§9）
- 共享文件边界 + 三个子任务范围（§10, §12）
- 9 处冲突的最终口径（§11）

### 三个并行子任务

#### 子任务 A: Admin / Data Backend
- 文件: schemas/dataset.schema.ts, schemas/task.schema.ts, dataset.service.ts, task.service.ts, **task-workflow.service.ts**, routers/datasets.ts, routers/tasks.ts
- 必须先完成 `task-workflow.service.ts`（B 和 C 依赖）

#### 子任务 B: Annotator Backend
- 文件: schemas/annotation.schema.ts, annotation.service.ts, routers/annotations.ts
- 依赖 A 的 `task-workflow.annotateTask()`

#### 子任务 C: Reviewer / Quality Backend
- 文件: schemas/review.schema.ts, review.service.ts, stats.service.ts, routers/reviews.ts, routers/stats.ts, routers/exports.ts
- 依赖 A 的 `task-workflow.reviewTask()`

---

## 并行实施流程

```
Step 1: 基础设施 ── 创建共享基础文件
  package.json → tsconfig.json → db.ts → error-handler.ts → role-guard.ts → index.ts(骨架)

Step 2: 三个子任务并行
  子任务A (task-workflow先完成) → B和C依赖A的状态流转
  子任务B (annotation)
  子任务C (review/stats/export)

Step 3: 集成测试 ── index.ts 注册所有 router → 端到端验证
```

---

## 现有 Spec 冲突与最终口径（共 9 处）

| # | 冲突位置 | 最终口径 | 影响文件 |
|---|---------|---------|---------|
| C1 | arch.md §4: 导出列为读操作 | **改为 admin only** | arch.md, yaml, role-guard |
| C2 | arch.md §4: 角色矩阵不明确 | **annotator 只能标、reviewer 只能审** | arch.md |
| C3 | yaml: 导出端点缺少身份参数 | **追加 X-User-Role + X-Username + 403** | yaml |
| C4 | arch.md §6: keyword 搜索范围 | **强制 input + modelAnswer + ann.comment** | arch.md |
| C5 | arch.md §6: latest 排序无 tiebreaker | **createdAt DESC → id DESC** | arch.md |
| C6 | arch.md §6: passRate 除 0 未定义 | **review 总数=0 时返回 0** | arch.md |
| C7 | yaml: 导出缺 Content-Disposition | **增加 attachment; filename=...** | yaml |
| C8 | yaml/arch: 写操作缺 403 响应 | **增加 403 Forbidden 响应** | yaml, arch.md |
| C9 | 未明确: body 中 annotator/reviewer 处理 | **必须忽略 body 中的身份字段** | arch.md |

---

## 工作文件产出清单

Codex 需要创建/修改以下文件：

### 后端（新建）
| 文件 | 职责 |
|------|------|
| `backend/package.json` | 依赖管理（express, prisma, zod, cors, tsx 等） |
| `backend/tsconfig.json` | TypeScript 配置 |
| `backend/src/index.ts` | Express 入口 + 中间件注册 + 静态文件 serve |
| `backend/src/db.ts` | Prisma 客户端单例 |
| `backend/src/middleware/error-handler.ts` | 统一错误处理 |
| `backend/src/middleware/role-guard.ts` | X-User-Role / X-Username 身份解析 |
| `backend/src/routers/datasets.ts` | 数据集 CRUD 路由 |
| `backend/src/routers/tasks.ts` | 任务列表/详情/JSONL 导入路由 |
| `backend/src/routers/annotations.ts` | 标注提交/查询路由 |
| `backend/src/routers/reviews.ts` | 复审提交/查询路由 |
| `backend/src/routers/stats.ts` | 质检统计路由 |
| `backend/src/routers/exports.ts` | JSONL 导出路由 |
| `backend/src/services/dataset.service.ts` | 数据集业务逻辑 |
| `backend/src/services/task.service.ts` | 任务查询/组装 TaskRow |
| `backend/src/services/task-workflow.service.ts` | **状态流转核心**（事务） |
| `backend/src/services/annotation.service.ts` | 标注查询 |
| `backend/src/services/review.service.ts` | 复审查询 |
| `backend/src/services/stats.service.ts` | 质检统计计算 |
| `backend/src/schemas/dataset.schema.ts` | Zod 校验 — dataset |
| `backend/src/schemas/task.schema.ts` | Zod 校验 — task |
| `backend/src/schemas/annotation.schema.ts` | Zod 校验 — annotation |
| `backend/src/schemas/review.schema.ts` | Zod 校验 — review |
| `backend/tests/setup.ts` | 测试环境初始化 |
| `backend/tests/test-import.ts` | JSONL 导入测试 |
| `backend/tests/test-annotation.ts` | 标注流转测试 |
| `backend/tests/test-review.ts` | 复审流转测试 |
| `backend/tests/test-export.ts` | 导出测试 |
| `backend/prisma/schema.prisma` | ✅ 已有，无需修改 |

### 前端（修改现有文件）
| 文件 | 改动 |
|------|------|
| `frontend/src/api/labelopsApi.ts` | 补充缺失方法 + 注入 X-User-Role / X-Username 请求头 |
| `frontend/src/services/labelopsService.ts` | 新增 `createHttpLabelOpsService()` |
| `frontend/src/App.tsx` | 注入 role/username 到 api 层 + 环境变量切换 mock |
| `frontend/vite.config.ts` | 添加 `/api` proxy |

---

## 约束清单

1. **代码位置**: 后端代码放 `backend/src/`，测试放 `backend/tests/`
2. **前端改动最小化**: 不修改组件 JSX，只改 service/api 层
3. **实现前必读**: 修改代码前先读 `.spec/SPEC-MANIFEST.md` 列出的必读文件
4. **遵守 CODE-STANDARD.md**: 函数职责单一、禁止 any、统一错误格式
5. **遵守 RULES.md**: 强制规则不可违反
6. **状态流转集中**: 所有 task.status 变更走 `task-workflow.service.ts`
7. **事务一致性**: annotation/review + status 更新在同一个 `$transaction` 中
8. **身份来源**: annotator/reviewer 从 `X-Username` 请求头取，不从 body 取
9. **鉴权规则**:
   - 写操作（POST/DELETE）必须提供 `X-User-Role` + `X-Username`
   - 写操作缺少 header → 返回 400 `{ error: "Session required" }`
   - 读操作 header 非强制，缺失视为 demo readonly
   - middleware 实现: `parseIdentity` 区分读写场景 + `requireRole()` 路由级 guard
10. **JSONL 导入**: 全部失败→400，部分成功→200+errors，行号精确
11. **Stats 公式**: passRate/rejectRate 分母为 review 总数
12. **错误格式**: 统一 `{ error: string, details?: unknown }`
13. **Zod 校验**: 所有外部输入必须校验，status/decision/score 合法取值由 Zod 确保
14. **配置与数据**: 所有新增配置同步 `.env.example`；数据库变更走 Prisma migration
15. **符合代码规范**: 不允许弱类型透传、硬编码、吞异常

---

## 参考文件路径

| 文件 | 路径 |
|------|------|
| CONFIG.md 参考 | `C:\Users\lxcyo\Documents\Codex\2026-05-23\new-chat\CONFIG.md` |
| DATA-LIFECYCLE.md 参考 | `C:\Users\lxcyo\Documents\Codex\2026-05-23\new-chat\DATA-LIFECYCLE.md` |
| CODE-STANDARD.md 参考 | `C:\Users\lxcyo\Documents\Codex\2026-05-23\new-chat\CODE-STANDARD.md` |
| DOCKER_PACKAGING_STANDARD.md 参考 | `C:\Users\lxcyo\Documents\Codex\2026-05-23\new-chat\DOCKER_PACKAGING_STANDARD.md` |
| HANDOFF.md 参考 | `C:\Users\lxcyo\Documents\Codex\2026-05-23\new-chat\HANDOFF.md` |

---

## 交付要求

- [ ] 所有后端路由/服务实现通过
- [ ] `npx tsx --check` 类型检查通过
- [ ] `npm test` 测试全部通过
- [ ] 代码符合 `CODE-STANDARD.md`
- [ ] 可迁移验证通过（Docker 构建 + 启动）
- [ ] `docs/DONE.md` 中的条目全部打勾
- [ ] `handoff/PRODUCTIZATION-HANDOFF.md` 已生成
- [ ] `handoff/IMPLEMENTATION-SUMMARY.md` 已生成
- [ ] `handoff/VERIFICATION-REPORT.md` 已生成
