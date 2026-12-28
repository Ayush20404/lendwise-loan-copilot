FROM node:22-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/web/next.config.js apps/web/next.config.js
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

COPY apps/web/ apps/web/
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN npm run build --workspace=@loan-copilot/web
RUN npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY --from=build /app/apps/web/next.config.js ./apps/web/next.config.js
COPY packages/shared/package.json packages/shared/package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/web/.next-prod ./apps/web/.next-prod

USER node
CMD ["npm", "run", "start", "--workspace=@loan-copilot/web"]
