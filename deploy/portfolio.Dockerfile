FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --no-fund --no-audit
COPY apps/ apps/
ENV NEXT_TELEMETRY_DISABLED=1
RUN AUTH_COOKIE_SECURE=true npm run build && npm prune --omit=dev && rm -rf apps/web/.next-prod/cache

FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tesseract-ocr tesseract-ocr-eng poppler-utils tini \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY apps/api/package.json ./apps/api/
COPY apps/api/migrations ./apps/api/migrations
COPY --from=build --chown=node:node /app/apps/web/.next-prod ./apps/web/.next-prod
COPY apps/web/package.json apps/web/next.config.js ./apps/web/
COPY deploy/portfolio.mjs ./
ARG REVISION=local
ENV RELEASE_REVISION=$REVISION
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 OMP_THREAD_LIMIT=1 PORT=8080
USER node
EXPOSE 8080
ENTRYPOINT ["tini", "--"]
CMD ["node", "portfolio.mjs"]
