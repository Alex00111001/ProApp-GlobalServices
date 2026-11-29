FROM node:24-bookworm-slim@sha256:e0e989b967dacc279681ed81774b2ce9eeebbb0efb8e0c427573235bebf1eda1 AS dependencies
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY backend/prisma.config.ts ./
COPY backend/prisma/schema.prisma ./prisma/schema.prisma
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build npm run prisma:gen \
    && npm prune --omit=dev --ignore-scripts --no-audit --no-fund \
    && test -f node_modules/.prisma/client/index.js

FROM node:24-bookworm-slim@sha256:e0e989b967dacc279681ed81774b2ce9eeebbb0efb8e0c427573235bebf1eda1
WORKDIR /app
ENV NODE_ENV=production
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node backend/package.json ./
COPY --chown=node:node backend/src ./src
USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
