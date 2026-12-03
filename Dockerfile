# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS base
WORKDIR /app

# Stage 1: 安装依赖（包含 better-sqlite3 原生编译所需工具）
FROM base AS deps
ARG APT_MIRROR=""
ARG NPM_REGISTRY=""
RUN if [ -n "${APT_MIRROR}" ] && [ -f /etc/apt/sources.list.d/debian.sources ]; then \
      sed -i "s|deb.debian.org|${APT_MIRROR}|g; s|security.debian.org|${APT_MIRROR}|g" /etc/apt/sources.list.d/debian.sources; \
    fi && \
    apt-get update && apt-get install -y --no-install-recommends \
      python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN if [ -n "${NPM_REGISTRY}" ]; then npm config set registry "${NPM_REGISTRY}"; fi && \
    npm ci

# Stage 2: 构建 Next.js standalone 与单文件幂等初始化脚本
FROM deps AS builder
ARG NEXT_PUBLIC_AMAP_KEY=""
ARG NEXT_PUBLIC_AMAP_SECURITY_CODE=""
ARG NEXT_PUBLIC_AMAP_SERVICE_HOST="/_AMapService"
ENV NEXT_PUBLIC_AMAP_KEY=${NEXT_PUBLIC_AMAP_KEY} \
    NEXT_PUBLIC_AMAP_SECURITY_CODE=${NEXT_PUBLIC_AMAP_SECURITY_CODE} \
    NEXT_PUBLIC_AMAP_SERVICE_HOST=${NEXT_PUBLIC_AMAP_SERVICE_HOST} \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS="--max-old-space-size=1024"

COPY . .
RUN npm run build
RUN mkdir -p dist-bootstrap && \
    ./node_modules/.bin/esbuild scripts/seed.ts \
      --bundle \
      --platform=node \
      --format=cjs \
      --external:better-sqlite3 \
      --outfile=dist-bootstrap/init-db.cjs

# Stage 3: 最小生产运行镜像
FROM node:24-bookworm-slim AS runner
WORKDIR /app

ARG APT_MIRROR=""
RUN if [ -n "${APT_MIRROR}" ] && [ -f /etc/apt/sources.list.d/debian.sources ]; then \
      sed -i "s|deb.debian.org|${APT_MIRROR}|g; s|security.debian.org|${APT_MIRROR}|g" /etc/apt/sources.list.d/debian.sources; \
    fi && \
    apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl sqlite3 \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    HOUSE_DB_PATH=/app/data/house.db \
    NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/drizzle ./drizzle
COPY --from=builder /app/dist-bootstrap/init-db.cjs ./init-db.cjs
COPY deploy/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x /app/docker-entrypoint.sh && \
    mkdir -p /app/data && \
    chown -R node:node /app

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

ENTRYPOINT ["/app/docker-entrypoint.sh"]
