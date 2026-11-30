# Stage 1: Install & build frontend + backend
FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY tsconfig.base.json ./
COPY backend/package.json backend/tsconfig.json ./backend/
COPY frontend/package.json frontend/tsconfig.json ./frontend/

RUN npm install

COPY backend ./backend
COPY frontend ./frontend

RUN npm --workspace=frontend run build && npm --workspace=backend run build

# Stage 2: Production runtime
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY package.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm install --omit=dev --workspace=backend

COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/src/db/migrations ./backend/dist/db/migrations
COPY --from=builder /app/frontend/dist ./frontend/dist

EXPOSE 3002

CMD ["node", "backend/dist/index.js"]
