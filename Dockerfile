# FlagGuard: Next.js dashboard + webhook receiver, built as a standalone server.
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/flagguard/package.json packages/flagguard/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter web build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 \
    FLAGGUARD_RULES=/app/flagguard.rules.json FLAGGUARD_DATA_DIR=/data
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY flagguard.rules.json ./
# The data volume inherits this owner on first mount.
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
