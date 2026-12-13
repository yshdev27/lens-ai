FROM node:24-bookworm-slim AS frontend
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app/api
COPY api/package*.json ./
RUN npm ci && mkdir /data && chown node:node /data
COPY api/ ./
COPY --from=frontend /app/web/out /app/web/out
ENV HOST=0.0.0.0 DB_PATH=/data/lens.sqlite
USER node
CMD ["node","server.ts"]
