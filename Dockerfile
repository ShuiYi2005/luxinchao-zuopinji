# ===== Stage 1: 构建前端 =====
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

# ===== Stage 2: 构建后端 =====
FROM node:20-alpine AS backend-builder

RUN apk add --no-cache openssl

WORKDIR /build/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npx prisma generate
RUN npm run build

# ===== Stage 3: 运行 =====
FROM node:20-alpine

RUN apk add --no-cache openssl wget su-exec

WORKDIR /app

# 从 Stage 1 复制前端产物
COPY --from=frontend-builder /build/frontend/dist ./frontend/dist

# 从 Stage 2 复制后端编译产物和依赖
COPY --from=backend-builder /build/backend/dist ./backend/dist
COPY --from=backend-builder /build/backend/node_modules ./backend/node_modules
COPY --from=backend-builder /build/backend/prisma ./backend/prisma
COPY --from=backend-builder /build/backend/package.json ./backend/

# 复制 seed 脚本
COPY scripts/seed.ts ./scripts/seed.ts

# 暴露端口
EXPOSE 3000

# 启动脚本：migration → seed（如库空）→ 启动服务
COPY scripts/start.sh /app/scripts/start.sh
RUN chmod +x /app/scripts/start.sh \
    && mkdir -p /app/backend/data \
    && chown -R node:node \
      /app/backend/data \
      /app/backend/prisma \
      /app/backend/node_modules/@prisma \
    && if [ -d /app/backend/node_modules/.prisma ]; then chown -R node:node /app/backend/node_modules/.prisma; fi

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:${PORT:-3000}/api/datasets || exit 1

USER node

CMD ["/app/scripts/start.sh"]
