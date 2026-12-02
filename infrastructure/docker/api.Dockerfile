# syntax=docker/dockerfile:1.7
# HireFlow ATS API: production image (multi-stage, non-root, healthchecked).
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY services/api/package.json services/api/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile --filter api...
COPY services/api services/api
COPY packages/contracts packages/contracts
RUN pnpm --filter api build \
 && pnpm --filter api deploy --prod /out \
 && cp -r services/api/dist /out/dist \
 && cp packages/contracts/openapi.yaml /out/openapi.yaml

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    OPENAPI_PATH=/app/openapi.yaml \
    STORAGE_LOCAL_DIR=/data/storage
WORKDIR /app
RUN mkdir -p /data/storage && chown -R node:node /data
COPY --from=build --chown=node:node /out /app
USER node
EXPOSE 4000
VOLUME ["/data/storage"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/v1/health/live || exit 1
CMD ["node", "dist/server.js"]
