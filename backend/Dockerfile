FROM node:24-trixie-slim@sha256:83079001d4ca6bf276035aa1c7b819b9542fc87a858a4fdc52ccc014bbf92143 AS dependencies
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY backend/prisma.config.ts ./
COPY backend/prisma/schema.prisma ./prisma/schema.prisma
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build npm run prisma:gen \
    && npm prune --omit=dev --ignore-scripts --no-audit --no-fund \
    && rm -rf node_modules/@typescript/typescript-linux-x64 \
    && test -f node_modules/.prisma/client/index.js

FROM gcr.io/distroless/nodejs24-debian13:nonroot-amd64@sha256:dfb1dfa6967ad1bfebb2a2a15eeff95b30a6ff5609d443e96c667f9c52a854af
WORKDIR /app
ENV NODE_ENV=production
COPY --from=dependencies --chown=65532:65532 /app/node_modules ./node_modules
COPY --chown=65532:65532 backend/package.json ./
COPY --chown=65532:65532 backend/src ./src
USER 65532:65532
EXPOSE 3000
ENTRYPOINT ["/nodejs/bin/node"]
CMD ["src/index.js"]
