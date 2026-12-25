# syntax=docker/dockerfile:1

# ---- Stage 1: build the React client ----
FROM node:22-alpine AS client-build
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- Stage 2: build the TypeScript API ----
FROM node:22-alpine AS server-build
WORKDIR /app
COPY package.json package-lock.json tsconfig.server.json ./
COPY server.ts ./
COPY src ./src
COPY scripts ./scripts
RUN npm ci
RUN npm run build:server

# ---- Stage 3: production server (no dev dependencies, no client source) ----
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=server-build /app/dist ./dist
COPY --from=client-build /app/client/dist ./client/dist

# Don't run as root inside the container
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://localhost:3000/api/health || exit 1
CMD ["node", "dist/server.js"]
