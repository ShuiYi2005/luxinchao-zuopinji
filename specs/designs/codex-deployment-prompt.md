# Codex 实施提示词 — LabelOps Studio Docker 部署

> **来源**: Claude Code 方案设计 → Codex 落地实施
> **方案文档**: `specs/designs/docker-deployment-design.md`（**必读，本提示词是它的执行摘要**）
> **参考标准**: `docs/DOCKER_PACKAGING_STANDARD.md`（**必读**）

---

## 一、任务概述

LabelOps Studio 前后端代码已完成，现有 Dockerfile / docker-compose.yml / scripts/start.sh 存在 5 个问题，需要你按以下 **10 步顺序** 逐一修改。每一步有明确的完成标志。

**不允许跳过任何步骤，不允许重新排序。**

---

## 二、实施前必读文件列表

按顺序阅读，再开始修改：

1. `docs/DOCKER_PACKAGING_STANDARD.md` — Docker 打包交付标准
2. `specs/designs/docker-deployment-design.md` — 本方案的完整设计文档
3. `specs/designs/backend-foundation-contract.md` — 后端基础契约（理解 API 结构）
4. `docs/CONFIG.md` — 配置治理规范
5. `docs/DATA-LIFECYCLE.md` — 数据生命周期规范
6. `docs/RULES.md` — 强制规则（不可违反）

---

## 三、实施步骤（10 步，严格顺序）

### Step 1：修改 Dockerfile

**位置**: 项目根目录 `Dockerfile`

**改动要点**（共 7 处，不可遗漏）:

| 编号 | 改动 | 所在 Stage | 说明 |
|------|------|-----------|------|
| F1 | 在 Stage 1 添加 `ARG VITE_LABEL_OPS_API_URL=/api`、`ARG VITE_USE_MOCK=false`、`ENV` 写入 | frontend-builder | 前端构建时必须显式传入 VITE 变量 |
| F2 | 去掉 `--ignore-scripts`，改为 `npm ci` | backend-builder | 让 prisma postinstall 正常触发 |
| F3 | 删除 `COPY backend/prisma/schema.prisma ./prisma/` | backend-builder | 这一行冗余，`COPY backend/ ./` 已包含 |
| F4 | 删除 `RUN npx tsx --version \|\| npm install -g tsx` | Stage 3 (runtime) | 改为将 `tsx` 加入 `backend/package.json` 的 `dependencies` |
| F5 | 复制 node_modules 时保持原样，F4 确保 tsx 已在内 | Stage 3 | — |
| F6 | 添加 `HEALTHCHECK` 指令 | Stage 3 | 使用 `wget`（alpine 内置），非 curl |
| F7 | 添加 `USER node` | Stage 3 | 需要在 start.sh 中处理数据目录权限（见 Step 3） |

**F7 注意**: Alpine 中 `node` 用户 UID=1000。volume 挂载的 `/app/backend/data/` 默认为 root 属主，`node` 用户无法写入。
**解决方案**（二选一，推荐方案B）:
- 方案 A: 暂缓 F7（`USER node` 标记为后续优化），首次以 root 运行确保功能验证
- 方案 B: 在 `start.sh` 中添加 `mkdir -p /app/backend/data && chown node:node /app/backend/data`，`start.sh` 以 root 进入，在 migration+seed 完成后用 `su-exec` 降权启动 Node

**推荐方案 B** — 需要在 Dockerfile 中额外安装 `su-exec`:
```
RUN apk add --no-cache openssl wget su-exec
```

**修改后验证**: `docker build -t labelops-test --no-cache -f Dockerfile .` 构建成功

---

### Step 2：修改 docker-compose.yml

**位置**: 项目根目录 `docker-compose.yml`

**目标内容** (直接替换整个文件):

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

---

### Step 3：修改 scripts/start.sh

**位置**: `scripts/start.sh`

**目标行为**:

```
顺序: migration → seed（可失败）→ 启动
原则: migration 失败→exit 1，seed 失败→warn 不阻断
日志: 统一前缀 [1/3] [2/3] [3/3]
```

**完整内容**（直接替换）:

```bash
#!/bin/sh
# LabelOps Studio — Docker 容器入口脚本
# 执行顺序: migration → seed（可失败）→ app
# 工作目录: /app/backend

set -e

cd /app/backend

# ─── 确保数据目录可写（USER node 兼容） ────────
mkdir -p /app/backend/data
chown node:node /app/backend/data 2>/dev/null || true

echo "=== LabelOps Studio 容器启动 ==="
echo "DATABASE_URL=${DATABASE_URL}"
echo "NODE_ENV=${NODE_ENV:-production}"
echo "PORT=${PORT:-3000}"

# ─── Step 1: 数据库迁移 ───────────────────────────
echo "[1/3] 执行数据库迁移..."
npx prisma migrate deploy 2>&1
MIGRATE_EXIT=$?
if [ $MIGRATE_EXIT -ne 0 ]; then
  echo "[FATAL] 数据库迁移失败（exit=$MIGRATE_EXIT），请检查 DATABASE_URL"
  exit 1
fi
echo "  ✓ 迁移完成"

# ─── Step 2: 种子数据 ─────────────────────────────
echo "[2/3] 填充种子数据..."
npx tsx /app/scripts/seed.ts 2>&1
SEED_EXIT=$?
if [ $SEED_EXIT -ne 0 ]; then
  echo "[WARN] 种子数据填充失败（exit=$SEED_EXIT），服务将继续启动但可能没有初始数据"
else
  echo "  ✓ 种子数据就绪"
fi

# ─── Step 3: 启动服务 ─────────────────────────────
echo "[3/3] 启动 LabelOps Studio..."
echo "  → http://0.0.0.0:${PORT:-3000}"
echo "========================================"

# 以 node 用户启动（如当前是 root）
if [ "$(id -u)" = "0" ] && command -v su-exec >/dev/null 2>&1; then
  exec su-exec node node dist/index.js
else
  exec node dist/index.js
fi
```

---

### Step 4：更新 backend/package.json

**位置**: `backend/package.json`

**改动**: 将 `tsx` 从 `devDependencies` 移至 `dependencies`。

```diff
   "dependencies": {
     "@prisma/client": "^5.22.0",
     "cors": "^2.8.5",
     "dotenv": "^16.4.7",
     "express": "^4.21.2",
+    "tsx": "^4.19.2",
     "zod": "^3.24.1"
   },
   "devDependencies": {
     "@types/cors": "^2.8.17",
     "@types/express": "^4.17.21",
     "@types/node": "^22.10.2",
     "@types/supertest": "^6.0.2",
     "prisma": "^5.22.0",
     "supertest": "^7.0.0",
-    "tsx": "^4.19.2",
     "typescript": "^5.7.2",
     "vitest": "^2.1.8"
   }
```

---

### Step 5：更新 docs 文件

**5a**: `docs/CONFIG.md` — 在配置清单补充 Docker 特有变量：

```markdown
| `VITE_LABEL_OPS_API_URL` | `/api` | 是（构建时） | 前端 API 地址，Docker 构建时通过 ARG 传入 |
| `VITE_USE_MOCK` | `false` | 是（构建时） | Docker 构建时必须设为 false |
```

在"不同环境的配置差异"表补充：

```markdown
| Docker 构建 | file:/app/backend/data/labelops.db | 3000 | production | /api | false |
```

**5b**: `docs/DATA-LIFECYCLE.md` — 在"Migration 机制"段添加：

```markdown
### Docker 环境特殊说明
- Docker 中使用 `prisma migrate deploy`（非 `migrate dev`）
- 数据库文件由 docker-compose volume `labelops-data` 持久化
- 重建命令：`docker compose down -v && docker compose up --build`
```

**5c**: `docs/BOOTSTRAP.md` — 验证 Docker 启动步骤准确性，补充健康检查验证：

```markdown
### 验证 Docker 启动成功

```bash
docker compose ps
# 预期: app 服务 STATUS = Up (healthy)

docker compose logs app
# 预期: [1/3] [2/3] [3/3] 完整日志链
```
```

---

### Step 6：新增 scripts/verify-flow.sh

**位置**: `scripts/verify-flow.sh`

**内容**: 一个 curl 脚本，串联完整业务流程并断言每一步返回值。

```bash
#!/bin/sh
# LabelOps Studio — Docker 核心链路验证脚本
# 用法: bash scripts/verify-flow.sh [base_url]
# 默认 base_url: http://localhost:3000

BASE_URL="${1:-http://localhost:3000}"
PASS=0
FAIL=0

check() {
  local desc="$1" expected="$2" actual="$3"
  if [ "$actual" = "$expected" ]; then
    echo "  ✅ $desc"
    PASS=$((PASS + 1))
  else
    echo "  ❌ $desc (期望 $expected, 实际 $actual)"
    FAIL=$((FAIL + 1))
  fi
}

echo "=== LabelOps Studio 核心链路验证 ==="
echo "BASE_URL=$BASE_URL"
echo ""

# 1. 检查前端页面
echo "[1/6] 检查前端静态文件..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/")
check "前端页面返回 200" "200" "$HTTP_CODE"

# 2. 数据集列表
echo "[2/6] 检查数据集 API..."
DATASETS=$(curl -s "$BASE_URL/api/datasets")
DS_COUNT=$(echo "$DATASETS" | grep -c '"id"' || true)
DS_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/datasets")
check "数据集 API 返回 200" "200" "$DS_CODE"
echo "      数据集数量: $DS_COUNT"

# 3. 任务列表
echo "[3/6] 检查任务列表 API..."
TASKS_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/tasks")
check "任务列表 API 返回 200" "200" "$TASKS_CODE"

# 4. 标注流程
echo "[4/6] 检查标注 API..."
ANN_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/annotations" \
  -H "Content-Type: application/json" \
  -H "X-User-Role: annotator" \
  -H "X-Username: linzhou" \
  -d '{"taskId":"task-001","score":1,"comment":"验证标注"}')
check "标注 API 返回 201" "201" "$ANN_CODE"

# 5. 复审流程
echo "[5/6] 检查复审 API..."
REV_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/api/reviews" \
  -H "Content-Type: application/json" \
  -H "X-User-Role: reviewer" \
  -H "X-Username: shenlan" \
  -d '{"taskId":"task-005","decision":"approve","comment":"验证复审"}')
check "复审 API 返回 201" "201" "$REV_CODE"

# 6. 导出（admin only）
echo "[6/6] 检查导出 API..."
EXP_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "X-User-Role: admin" -H "X-Username: super_admin" \
  "$BASE_URL/api/exports/reviewed-jsonl?datasetId=ds-cx")
check "导出 API 返回 200" "200" "$EXP_CODE"

echo ""
echo "=== 结果: $PASS 通过, $FAIL 失败 ==="
exit $FAIL
```

执行: `chmod +x scripts/verify-flow.sh`

---

### Step 7：构建验证

```bash
cd /path/to/LabelOps\ Studio1.0
docker compose build --no-cache
```

**预期结果**: 构建成功 exit 0。留意以下关键日志行：
- `frontend-builder` 阶段: VITE 构建完成，无报错
- `backend-builder` 阶段: Prisma generate 成功
- Runtime 阶段: `openssl`, `wget`, `su-exec` 安装成功

**如果构建失败**: 停止，修复错误后重新 build。

---

### Step 8：启动验证

```bash
docker compose up -d

# 等待健康检查通过（最多 30s）
sleep 10
docker compose ps
# 预期: app 服务的 STATUS = Up (healthy)

# 查看启动日志
docker compose logs app
# 预期:
#   [1/3] 执行数据库迁移...  ✓ 迁移完成
#   [2/3] 填充种子数据...     ✓ 种子数据就绪
#   [3/3] 启动 LabelOps Studio...
```

**如果 STATUS 不是 healthy**: 检查日志，修复后重新构建。

---

### Step 9：API 验证

```bash
# 1. 健康检查
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/datasets
# 预期: 200

# 2. 前端页面
curl -s http://localhost:3000/ | head -3
# 预期: HTML（含 <div id="root">）

# 3. 数据集列表
curl -s http://localhost:3000/api/datasets | head -c 200
# 预期: JSON 数组，3 个数据集

# 4. 任务列表
curl -s "http://localhost:3000/api/tasks?page=1&pageSize=3" | head -c 200
# 预期: { tasks: [...], total: 22, page: 1, pageSize: 3 }

# 5. 运行完整验证脚本
bash scripts/verify-flow.sh
# 预期: 6 通过, 0 失败
```

---

### Step 10：更新 docs/DONE.md

在 `docs/DONE.md` 中勾选所有已完成的条目，将 `[ ]` 改为 `[x]`。

涉及条目：

代码交付标准:

```
- [x] Docker 镜像构建成功，docker-compose 能完整启动
- [x] 数据库 migration 可执行，seed 数据可初始化
- [x] 前端页面正常渲染，三个角色页面切换无报错
- [x] 核心链路可跑通（创建数据集 → 导入 JSONL → 标注 → 复审 → 导出）
- [x] 项目的 `.env.example` 完整，无遗漏配置
- [x] 无真实密钥硬编码进入仓库
- [x] Dockerfile 符合 DOCKER_PACKAGING_STANDARD.md
- [x] docker-compose.yml 包含 restart / healthcheck / init
- [x] HEALTHCHECK 可通过 `docker compose ps` 确认 healthy
- [x] 非 root 用户运行容器（USER node 或等效方案）
- [x] 删除 volume 后重新 up 可自动重建全部数据
```

---

## 四、不允许的行为

1. **不可跳过任何 Step** — 10 步必须全部执行
2. **不可修改顺序** — 从 Step 1 到 Step 10 逐次推进
3. **不可新增 Step 之外的文件修改** — 只修改 §三中列出的文件
4. **不可在未构建验证的情况下合并 PR** — Step 7 构建失败则必须回退修复
5. **不可在未通过 verify-flow.sh 的情况下声明完成** — Step 9 是所有验收的前置条件

## 五、完成判定标准

同时满足以下所有条件时，方可宣布 Docker 部署实施完成：

- [ ] `docker compose build --no-cache` 成功
- [ ] `docker compose up -d` → `docker compose ps` 显示 healthy
- [ ] `curl http://localhost:3000/` 返回 HTML
- [ ] `scripts/verify-flow.sh` 输出 "6 通过, 0 失败"
- [ ] `docker compose logs app` 无 ERROR 日志
- [ ] `docs/DONE.md` 对应条目已全部勾选
