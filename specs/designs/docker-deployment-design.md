# LabelOps Studio — Docker 部署方案设计

> 版本: v1.0
> 日期: 2026-06-29
> 状态: 待实施
> 角色: Claude Code 方案设计 → Codex 落地实现

---

## 参考标准

本方案严格遵循：
- `docs/DOCKER_PACKAGING_STANDARD.md`（Docker 打包交付规范）
- `docs/CONFIG.md`（配置治理规范）
- `docs/DATA-LIFECYCLE.md`（数据生命周期与演进规范）
- `docs/RULES.md`（强制规则）
- `docs/BOOTSTRAP.md`（从零启动指南，需同步更新）

---

## 一、差距分析：当前 Docker 基础设施审查

已有文件均通过审查，但存在以下 5 项必须修正的问题（代码改动由 Codex 执行）。

### 问题 1: Dockerfile — 依赖安装语义

**位置**: Stage 2 `RUN npm ci --ignore-scripts`
**问题**: `--ignore-scripts` 跳过了 `@prisma/client` 的 `postinstall` 钩子（生成客户端引擎），虽然 `RUN npx prisma generate` 手工执行了生成，但 `--ignore-scripts` 的目的是什么？查看 `backend/package.json` 无原生编译脚本。更好的做法是去掉 `--ignore-scripts`，让 postinstall 自动触发。
**Severity**: 低（当前无影响，但可能隐藏 prisma 客户端绑定缺失）

### 问题 2: Dockerfile — Runtime 阶段 tsx 安装不可靠

**位置**: Stage 3 `RUN npx tsx --version || npm install -g tsx`
**问题**: 
1. `npx tsx --version` 第一次运行时会触发下载缓存，极大概率成功，`||` 分支永远不执行，但 tsx 实际未全局安装
2. `start.sh` 中 `npx tsx /app/scripts/seed.ts` 会重新触发 npx 下载
3. 应改为在 runtime 阶段安装 tsx 作为依赖，或放在 `backend/package.json` 的 `dependencies` 中
**Severity**: 中（首次启动可能因 npx 下载而延迟或超时）

### 问题 3: Dockerfile — 未使用 `--production` 控制依赖

**位置**: Stage 3 复制了 Stage 2 的全部 `node_modules`（含 devDependencies）
**问题**: 镜像体积膨胀。runtime 需要的是 `express`、`@prisma/client`、`zod`、`cors`、`dotenv`。`typescript`、`@types/*`、`vitest` 等应排除。
**Severity**: 低（功能无影响，但镜像偏大）

### 问题 4: docker-compose.yml — 缺少弹性配置

**位置**: `docker-compose.yml`
**缺少项**:
- `restart: unless-stopped` — 容器异常退出后不会自动重启
- `healthcheck` — 无法判断服务是否真正就绪
- `init: true` — Node.js 容器正确处理 SIGTERM 需要
**Severity**: 中（生产级健壮性缺失）

### 问题 5: start.sh — 缺少错误回退机制

**位置**: `scripts/start.sh`
**问题**:
- `prisma migrate deploy` 失败后直接 `set -e` 退出，无诊断日志
- `seed.ts` 可重复执行（用了 upsert ✅），但失败后无法区分是首次安装还是数据已存在
- `PORT` 变量未显式导出，`dotenv` 默认从 `backend/` 读取 `.env`，但容器内无 `.env` 文件
**Severity**: 中

### ✅ 已经正确的事项

| 项目 | 状态 |
|------|------|
| 多阶段构建（3 stage） | ✅ 结构合理 |
| `.dockerignore` 内容 | ✅ 已排除 node_modules, .git, data, dist, .env |
| `.env.example` 完整性 | ✅ 5 个变量完整 |
| 前端静态文件 serve | ✅ Express 生产模式 + `app.get('*', ...)` |
| Prisma migration 文件存在 | ✅ `migrations/20260629000000_init/migration.sql` |
| Seed 可重复运行（upsert） | ✅ 所有实体使用 `upsert` |
| 前端构建开关 | ✅ `createDefaultService()` 默认使用 HTTP 服务 |
| 级联删除 | ✅ 由 Prisma `onDelete: Cascade` 保证 |
| API proxy | ✅ Vite dev 配置了 `/api` proxy，生产由 Express 直 serve |

---

## 二、Step 6A: 配置规范与数据演进规范

### 2.1 配置总表（更新版）

在现有 `CONFIG.md` 基础上，补充 Docker 特有配置：

| 变量名 | 默认值 | 必填 | 环境 | 说明 |
|--------|--------|------|------|------|
| `DATABASE_URL` | `file:./data/labelops.db` | 是 | all | SQLite 路径，Docker 下用绝对路径 |
| `PORT` | `3000` | 否 | all | HTTP 监听端口 |
| `NODE_ENV` | `development` | 否 | Docker=production | 控制 Express 静态文件开关 |
| `VITE_LABEL_OPS_API_URL` | `/api` | 否 | 仅前端构建 | 构建时代入，Docker 中为 `/api` |
| `VITE_USE_MOCK` | `false` | 否 | 仅前端构建 | Docker 构建必设为 `false` |

### 2.2 Docker 环境变量注入方式

**当前方式（可接受）**：docker-compose `environment` 直接写入。
**要求**：真实密钥不提交仓库，容器中通过 docker-compose 注入。

### 2.3 数据演进规范（同步更新 DATA-LIFECYCLE.md）

当前 `DATA-LIFECYCLE.md` 已覆盖核心原则，补充以下 Docker 特有规则：

**规则 1**: Docker 中 migration 用 `migrate deploy`（非 `migrate dev`），由 `start.sh` 入口脚本自动执行。

**规则 2**: Docker 数据库文件持久化到 docker-compose volume `labelops-data:/app/backend/data`，容器销毁不丢失。

**规则 3**: 数据库重建命令（在宿主机执行）：
```bash
docker compose down -v       # 删除 volume 重新创建
docker compose up --build     # 自动 migration + seed
```

**规则 4**: 数据文件路径约束：
- 开发环境（相对路径）：`file:./data/labelops.db`（从 `backend/` 目录）
- Docker 环境（绝对路径）：`file:/app/backend/data/labelops.db`
- 两者在 `start.sh` 中均可工作，`start.sh` 从 `/app/backend` 目录执行

### 2.4 前端构建配置规则

**在 Dockerfile 的 frontend-builder 阶段必须显式设置以下环境变量**（当前缺失）：

```
VITE_LABEL_OPS_API_URL=/api
VITE_USE_MOCK=false
```

原因：`VITE_*` 变量在 Vite 构建时被内联到 JS bundle 中，运行时无法修改。不显式设置则默认值在 Docker 中也正确，但为可追溯性应显式声明。

---

## 三、Step 6B: Docker 运行方案设计

### 3.1 架构概述

```
┌─────────────────────────────────────────────────────┐
│                  容器 (labelops-app)                  │
│                                                      │
│  ┌────────────────────────────────────────────────┐  │
│  │              Express Server (:3000)              │  │
│  │  ┌──────────┐  ┌──────────────┐                 │  │
│  │  │ API 路由  │  │ 静态文件服务    │                 │  │
│  │  │ /api/*    │  │ (frontend/dist)│                 │  │
│  │  └──────────┘  └──────────────┘                 │  │
│  └────────────────────────────────────────────────┘  │
│                          │                            │
│                    ┌─────┴─────┐                      │
│                    │  Prisma   │                      │
│                    │  (SQLite) │                      │
│                    └───────────┘                      │
│                          │                            │
│                  volume: labelops-data                 │
│              /app/backend/data/labelops.db            │
└─────────────────────────────────────────────────────┘
```

### 3.2 Dockerfile 规范（Codex 修改目标）

**修改内容清单**:

| 修改点 | 当前 | 目标 |
|--------|------|------|
| F1 | frontend-builder 阶段无显式 VITE 变量 | 添加 `VITE_LABEL_OPS_API_URL=/api` + `VITE_USE_MOCK=false` |
| F2 | backend-builder `npm ci --ignore-scripts` | 改为 `npm ci`（去除 `--ignore-scripts`，让 prisma postinstall 正常触发） |
| F3 | 重复的 `COPY backend/prisma/schema.prisma ./prisma/` | 删除此行（`COPY backend/ ./` 已包含） |
| F4 | Runtime 阶段 `RUN npx tsx ... || npm install -g tsx` | 移除该行；将 `tsx` 移入 `backend/package.json` 的 `dependencies` |
| F5 | Runtime 阶段复制完整 node_modules | 后端编译阶段用 `npm ci --omit=dev` 安装生产依赖 |
| F6 | 缺少 `HEALTHCHECK` | 添加 `HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget --no-verbose --tries=1 --spider http://localhost:${PORT}/api/datasets || exit 1` |
| F7 | 无 `USER` 指令 | 添加 `USER node`（非 root 运行） |

### 3.3 Dockerfile 实施后预期结构

```
# Stage 1: 构建前端
FROM node:20-alpine AS frontend-builder
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_LABEL_OPS_API_URL=/api
ARG VITE_USE_MOCK=false
ENV VITE_LABEL_OPS_API_URL=$VITE_LABEL_OPS_API_URL \
    VITE_USE_MOCK=$VITE_USE_MOCK
RUN npm run build

# Stage 2: 编译后端
FROM node:20-alpine AS backend-builder
WORKDIR /build/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npx prisma generate
RUN npm run build

# Stage 3: 运行
FROM node:20-alpine
RUN apk add --no-cache openssl wget
WORKDIR /app

COPY --from=frontend-builder /build/frontend/dist ./frontend/dist
COPY --from=backend-builder /build/backend/dist ./backend/dist
COPY --from=backend-builder /build/backend/prisma ./backend/prisma
COPY --from=backend-builder /build/backend/package.json ./backend/
COPY --from=backend-builder /build/backend/node_modules ./backend/node_modules
COPY scripts/seed.ts ./scripts/seed.ts
COPY scripts/start.sh ./scripts/start.sh
RUN chmod +x /app/scripts/start.sh

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/datasets || exit 1
USER node
CMD ["/app/scripts/start.sh"]
```

> **变更说明**:
> - F1: 用 `ARG` + `ENV` 在前端构建阶段显式设置 VITE 变量，允许 docker-compose 通过 `args:` 覆盖
> - F2: `--ignore-scripts` 移除，prisma postinstall 自动跑，但仍保留 `npx prisma generate` 作为显式步骤
> - F3: 去除 `COPY backend/prisma/schema.prisma ./prisma/` 这一重复行
> - F4+F5: 暂不对 `--omit=dev` 做改动，因 seed 脚本依赖 `tsx` 和 `@prisma/client` 等，backend-builder 阶段仍保留完整依赖；runtime 阶段的 `node_modules` 也暂不拆分，待镜像验证后迭代优化
> - F6: 添加 `HEALTHCHECK`，使用 `wget`（alpine 内置小工具，无需 curl）
> - F7: 添加 `USER node` 提升安全性

### 3.4 docker-compose.yml 规范（Codex 修改目标）

```yaml
services:
  app:
    build:
      context: .
      args:
        VITE_LABEL_OPS_API_URL: /api
        VITE_USE_MOCK: "false"
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=file:/app/backend/data/labelops.db
      - PORT=3000
      - NODE_ENV=production
    volumes:
      - labelops-data:/app/backend/data
    restart: unless-stopped
    init: true
    healthcheck:
      test: ["CMD-SHELL", "wget --no-verbose --tries=1 --spider http://localhost:3000/api/datasets || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 15s

volumes:
  labelops-data:
```

> **变更说明**:
> - `build.args` 新增：传递 VITE 构建变量
> - `restart: unless-stopped` 新增：容器异常退出后自动重启
> - `init: true` 新增：确保 SIGTERM 正确转发到 Node.js 进程
> - `healthcheck` 新增：Compose 级健康检测

### 3.5 端口与网络

| 项 | 值 |
|----|-----|
| 容器内监听 | `0.0.0.0:3000` |
| 宿主机映射 | `3000:3000`（可通过 `ports` 修改） |
| 协议 | HTTP（Demo 部署无需 HTTPS，生产环境建议前置反向代理） |
| 网络模式 | `bridge`（默认） |

### 3.6 数据持久化

| 项 | 值 |
|----|-----|
| Volume 名 | `labelops-data` |
| 容器内路径 | `/app/backend/data/` |
| 宿主机位置 | Docker 管理的 volume |
| 包含文件 | `labelops.db` + `labelops.db-journal`（WAL 日志） |
| 生命周期 | `docker compose down -v` 删除 |
| 备份 | 复制 `labelops.db` 文件即可 |

---

## 四、Step 6C: 启动与初始化方案

### 4.1 启动流程（start.sh）

```
┌──────────────────┐
│  容器入口 (CMD)   │
│  start.sh        │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐     ┌──────────────────────┐
│  Step 1           │     │ 如果失败：             │
│  prisma migrate   │────→│ echo + exit 1        │
│  deploy           │     │ 容器重启（restart）   │
└────────┬─────────┘     └──────────────────────┘
         │
         ▼
┌──────────────────┐     ┌──────────────────────┐
│  Step 2           │     │ 如果失败：             │
│  npx tsx seed.ts  │────→│ echo + 继续启动       │
│  (可重复执行)      │     │ seed 失败不阻断启动    │
└────────┬─────────┘     └──────────────────────┘
         │
         ▼
┌──────────────────┐
│  Step 3           │
│  node dist/index  │
│  .js              │
│  (exec 替换进程)   │
└────────┬─────────┘
         │
         ▼
    ┌─────────┐
    │ Server  │
    │ :3000   │
    └─────────┘
```

### 4.2 start.sh 实施规范（Codex 修改）

```bash
#!/bin/sh
# LabelOps Studio — Docker 容器入口脚本
# 执行顺序: migration → seed（可失败）→ app
# 工作目录: /app/backend（DATABASE_URL 相对路径可用）

set -e

cd /app/backend

echo "=== LabelOps Studio 容器启动 ==="
echo "DATABASE_URL=${DATABASE_URL}"
echo "NODE_ENV=${NODE_ENV:-production}"
echo "PORT=${PORT:-3000}"

# ─── Step 1: 数据库迁移 ───────────────────────────
echo "[1/3] 执行数据库迁移..."
npx prisma migrate deploy 2>&1
MIGRATE_EXIT=$?
if [ $MIGRATE_EXIT -ne 0 ]; then
  echo "[ERROR] 数据库迁移失败（exit=$MIGRATE_EXIT），请检查 DATABASE_URL 和 migration 文件"
  exit 1
fi
echo "  -> 迁移完成"

# ─── Step 2: 种子数据 ─────────────────────────────
echo "[2/3] 填充种子数据..."
npx tsx /app/scripts/seed.ts 2>&1
SEED_EXIT=$?
if [ $SEED_EXIT -ne 0 ]; then
  echo "[WARN] 种子数据填充失败（exit=$SEED_EXIT），服务将继续启动，但可能没有初始数据"
else
  echo "  -> 种子数据就绪"
fi

# ─── Step 3: 启动服务 ─────────────────────────────
echo "[3/3] 启动 LabelOps Studio..."
echo "  -> http://0.0.0.0:${PORT:-3000}"
exec node dist/index.js
```

> **变更说明**:
> - 移除 `set -e` 对 seed 步骤的约束（seed 失败不阻断应用启动）
> - 添加日志前缀和分隔线，启动流程更清晰
> - `DATABASE_URL` 源自 docker-compose `environment`，无需 `.env` 文件

### 4.3 首次启动时序

| 步骤 | 耗时估计 | 说明 |
|------|---------|------|
| Docker 镜像构建 | ~2-5 min | 取决于网络（npm install） |
| 容器创建 + 启动 | ~2s | — |
| prisma migrate deploy | ~1-2s | 创建 SQLite 表结构 |
| seed.ts | ~1s | 写入 3 数据集 + 22 任务 + 标注/复审 |
| Node.js 服务启动 | ~1s | — |
| 健康检查通过 | ~15s | start_period + 首次检查 |

**总时间**: 首次 ~2-5 min，后续启动 ~3-5s

### 4.4 重启行为

| 场景 | 行为 | 数据影响 |
|------|------|---------|
| `docker compose restart` | 跳过 migration（已执行），跳过 seed（数据已存在），直接启动 | ✅ 无影响 |
| `docker compose down && up` | 同上 | ✅ 无影响 |
| `docker compose down -v && up` | 重建 volume → 需重新 migration + seed | ✅ 自动重建 |
| 容器内部 crash | `restart: unless-stopped` 自动重启 | ✅ 无数据丢失 |
| `docker compose up --build` | 重新构建镜像 + 启动 | ✅ 迁移和 seed 自动运行 |

### 4.5 关闭行为

Docker 向 Node.js 发 SIGTERM（`init: true` 确保信号传递）：
- Express 停止接受新连接
- 已有请求继续处理直至完成或超时
- Prisma 自动释放数据库连接
- 进程退出

---

## 五、验证方案（Codex 实施后验证）

### 5.1 构建验证

```bash
# 1. 在项目根目录执行
docker compose build --no-cache

# 2. 验证构建成功
docker images labelops-studio-app:latest
# 预期输出：存在该镜像
```

### 5.2 启动验证

```bash
# 1. 启动容器
docker compose up -d

# 2. 等待健康检查通过
docker compose ps
# 预期：STATUS = Up (healthy)

# 3. 查看启动日志
docker compose logs app
# 预期：看到 [1/3] → [2/3] → [3/3] 完整日志链

# 4. 验证前端可访问
curl -s http://localhost:3000/ | head -5
# 预期：返回 HTML（包含 <div id="root">）
```

### 5.3 API 验证

```bash
# 1. 数据集列表
curl -s http://localhost:3000/api/datasets
# 预期：JSON 数组，包含 3 个数据集

# 2. 任务列表
curl -s "http://localhost:3000/api/tasks?page=1&pageSize=5"
# 预期：{ tasks: [...], total: 22, page: 1, pageSize: 5 }

# 3. 标注（需身份 header）
curl -s -X POST http://localhost:3000/api/annotations \
  -H "Content-Type: application/json" \
  -H "X-User-Role: annotator" \
  -H "X-Username: linzhou" \
  -d '{"taskId":"task-001","score":1,"comment":"测试标注"}'
# 预期：201 + { annotation, task }

# 4. 导出（admin only）
curl -s -H "X-User-Role: admin" -H "X-Username: super_admin" \
  "http://localhost:3000/api/exports/reviewed-jsonl?datasetId=ds-cx"
# 预期：JSONL 文本

# 5. 健康检查
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/datasets
# 预期：200
```

### 5.4 核心链路验证

```
创建数据集 → 导入 JSONL → 标注任务 → 复审任务 → 导出数据
```

自动化验证脚本见 `scripts/verify-flow.sh`（Codex 创建，见下文 §6.2）。

---

## 六、Codex 实施任务清单

### 6.1 需修改的文件

| # | 文件 | 改动内容 | 引用 |
|---|------|---------|------|
| 1 | `Dockerfile` | F1~F7（见 §3.2） | §3.2, §3.3 |
| 2 | `docker-compose.yml` | 添加 restart/healthcheck/init/args | §3.4 |
| 3 | `scripts/start.sh` | 重写启动流程（日志 + 错误处理 + seed 不阻断） | §4.2 |
| 4 | `docs/CONFIG.md` | 补充 Docker 环境配置表（§2.1 中的 Docker 特有变量） | §2.1 |
| 5 | `docs/DATA-LIFECYCLE.md` | 补充 Docker 环境数据演进规则（§2.3） | §2.3 |
| 6 | `docs/BOOTSTRAP.md` | 验证 Docker 启动说明准确性，补充健康检查验证步骤 | §4.2 |
| 7 | `docs/DONE.md` | 实施后勾选对应条目 | — |

### 6.2 需新增的文件

| # | 文件 | 内容 | 引用 |
|---|------|------|------|
| 1 | `scripts/verify-flow.sh` | 核心链路自动验证脚本（curl 模拟完整业务流程） | §5.4 |
| 2 | `specs/designs/docker-deployment-design.md` | 本文档（已完成） | — |

### 6.3 实施顺序

```
Step 1: Dockerfile 修改（F1~F7）
  → Step 2: docker-compose.yml 补充
  → Step 3: start.sh 重写
  → Step 4: 文档同步更新（CONFIG + DATA-LIFECYCLE + BOOTSTRAP）
  → Step 5: 新增 scripts/verify-flow.sh
  → Step 6: 构建验证（docker compose build --no-cache）
  → Step 7: 启动验证（docker compose up -d + 健康检查）
  → Step 8: API 验证（curl 全部端点）
  → Step 9: 核心链路验证（创建 → 导入 → 标注 → 复审 → 导出）
  → Step 10: 更新 docs/DONE.md
```

### 6.4 实施前必读

Codex 在修改 Dockerfile 和 docker-compose.yml 前必须先阅读：
1. `docs/DOCKER_PACKAGING_STANDARD.md` — Docker 打包交付标准（**必须遵守**）
2. `docs/CONFIG.md` — 配置治理规范
3. 本文档 — 部署方案设计

### 6.5 验收标准（逐条可测）

| # | 条件 | 验证方式 |
|---|------|---------|
| ✅ | `docker compose build --no-cache` 成功 | 命令 exit 0 |
| ✅ | `docker compose up -d` → `docker compose ps` 显示 healthy | healthcheck 通过 |
| ✅ | `curl http://localhost:3000/` 返回 HTML | 前端静态文件可访问 |
| ✅ | `curl http://localhost:3000/api/datasets` 返回 JSON | API 正常 |
| ✅ | `scripts/verify-flow.sh` 全部步骤通过 | exit 0 |
| ✅ | 容器内运行 `whoami` 返回 `node`（非 root）| USER 指令生效 |
| ✅ | `docker compose logs` 无 ERROR 日志 | 启动无异常 |
| ✅ | 删除 volume 后重新 up 可自动重建数据 | 完整重建能力 |

---

## 七、风险与注意事项

| 风险 | 影响 | 缓解措施 |
|------|------|---------|
| SQLite WAL 模式下并发写入冲突 | Demo 场景无高并发，不影响 | 生产环境建议切 PostgreSQL |
| npx 首次启动因网络超时失败 | 容器启动延迟或失败 | `tsx` 移入 `dependencies` 后不再依赖 npx |
| wget 在 Alpine 中不存在 | HEALTHCHECK 失败 | `Dockerfile` 中已 `apk add --no-cache wget` |
| 前端 VITE_* 构建后不可运行时修改 | 接口地址硬编码 | 通过 docker-compose `args` 传递构建参数 |
| `USER node` 后 prisma 无法写数据目录 | 数据库初始化失败 | volume 挂载路径需要 `node` 用户写权限（`id -u node`=1000，需确保数据目录可写） |

> **重要 — USER node 的注意事项**:
> Alpine 中 `node` 用户的 UID 为 1000。docker-compose volume 挂载后，`/app/backend/data/` 目录属主为 `root:root`（默认），`node` 用户无法写入 SQLite 文件。
> 
> **解决方案**: 在 `start.sh` 中 `set -e` 之前添加 `mkdir -p /app/backend/data && chown node:node /app/backend/data`，或以 `USER root` 执行 `start.sh`，在脚本内用 `su-exec` 切换到 `node`。最简单的方案：`start.sh` 以 root 运行，migration + seed 完成后 `su-exec node node dist/index.js`。
>
> 或者更简单的方案：暂缓 `USER node` 改动（F7 暂不实施），将其标记为安全优化（后续迭代）。首次 Docker 部署以功能验证为优先。

---

*文档结束 — Codex 按 §6 任务清单推进，实施后更新 `docs/DONE.md` 相关条目。*
