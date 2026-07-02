# ARCHITECTURE.md — 源码隔离架构

## 架构总览

```
┌──────────────┐    HTTP (JSON/NDJSON)    ┌──────────────┐
│   Frontend   │ ◄──────────────────────► │   Backend    │
│  (Vite/React) │                          │ (Express/TS) │
│  port 5173    │                          │  port 3000   │
└──────────────┘                          └──────┬───────┘
                                                 │
                                          ┌──────▼───────┐
                                          │    SQLite     │
                                          │  (Prisma ORM) │
                                          └──────────────┘
```

## 分层职责

### Frontend 层
- `src/types/domain.ts` — 领域类型（以 specs/schemas/ 为事实源）
- `src/api/labelopsApi.ts` — HTTP API 客户端 + 请求头注入
- `src/services/labelopsService.ts` — 业务服务层（可切换 mock/HTTP）
- `src/components/*` — 页面组件（admin / annotator / reviewer 视图）

### Backend 层
| 子层 | 职责 | 目录 |
|------|------|------|
| Router | 路由转发 + 参数提取 + 调用 service | `src/routers/` |
| Service | 业务逻辑 + Prisma 查询 | `src/services/` |
| Schema | Zod 校验定义 | `src/schemas/` |
| Middleware | 错误处理 / 角色守卫 | `src/middleware/` |

### 数据流向
```
HTTP Request → Middleware(解析身份) → Router(参数提取/Zod校验) 
  → Service(业务逻辑) → Prisma(数据库) → Response
```

## 关键设计决策

### 状态流转集中管理
所有 Task.status 的变更集中在 `task-workflow.service.ts` 中：
- `annotateTask()` — 创建 Annotation + status → labeled
- `reviewTask()` — 创建 Review + status 按 decision 变更
- router/service 不允许直接 `prisma.task.update({ data: { status } })`

### Demo 级权限
- 通过 `X-User-Role` 和 `X-Username` 请求头传递身份
- `role-guard.ts` middleware 解析请求头并附加到 `req.user`
- annotator role 不能调用 admin 接口，reviewer role 不能调用 annotator 接口
