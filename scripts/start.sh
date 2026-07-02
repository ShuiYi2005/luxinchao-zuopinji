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
set +e
npx prisma migrate deploy 2>&1
MIGRATE_EXIT=$?
set -e
if [ $MIGRATE_EXIT -ne 0 ]; then
  echo "[FATAL] 数据库迁移失败（exit=$MIGRATE_EXIT），请检查 DATABASE_URL"
  exit 1
fi
echo "  ✓ 迁移完成"

# ─── Step 2: 种子数据 ─────────────────────────────
echo "[2/3] 填充种子数据..."
set +e
npx tsx /app/scripts/seed.ts 2>&1
SEED_EXIT=$?
set -e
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
