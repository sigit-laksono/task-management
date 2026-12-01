# Stage 1: Install & build frontend + backend
FROM node:24-alpine AS builder
WORKDIR /app

# Lockfile + `npm ci`: every build installs exactly the versions in package-lock.json.
COPY package.json package-lock.json ./
COPY tsconfig.base.json ./
COPY backend/package.json backend/tsconfig.json ./backend/
COPY frontend/package.json frontend/tsconfig.json ./frontend/

RUN npm ci

COPY backend ./backend
COPY frontend ./frontend

RUN npm --workspace=frontend run build && npm --workspace=backend run build

# Stage 2: Production runtime
FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm ci --omit=dev --workspace=backend && npm cache clean --force

COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/src/db/migrations ./backend/dist/db/migrations
COPY --from=builder /app/frontend/dist ./frontend/dist

# Run as the image's unprivileged user; the app only reads its files and talks to Postgres.
USER node

EXPOSE 3002

CMD ["node", "backend/dist/index.js"]
