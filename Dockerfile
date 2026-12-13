FROM node:24-bookworm-slim AS frontend
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app/api
COPY api/package*.json ./
RUN npm ci --omit=dev
COPY api/server.ts api/rag.ts api/db.ts api/schema.sql ./
COPY --from=frontend /app/web/out /app/web/out
ENV NODE_ENV=production
USER node
CMD ["node","server.ts"]
