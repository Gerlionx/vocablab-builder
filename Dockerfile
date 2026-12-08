# VocabLab — production Node (Nitro) image for Cerberus
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Explicit Node server preset — Lovable defaults lean Cloudflare.
ENV NITRO_PRESET=node-server
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV NITRO_HOST=0.0.0.0
ENV NITRO_PORT=3000

RUN addgroup -S vocablab && adduser -S vocablab -G vocablab \
  && mkdir -p /app/uploads /app/scripts /app/deploy && chown -R vocablab:vocablab /app/uploads

COPY --from=builder --chown=vocablab:vocablab /app/.output ./.output
COPY --from=builder --chown=vocablab:vocablab /app/node_modules/postgres ./node_modules/postgres
COPY --from=builder --chown=vocablab:vocablab /app/deploy/schema.sql ./deploy/schema.sql
COPY scripts/db-migrate.mjs /app/scripts/db-migrate.mjs
COPY deploy/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
  && chown vocablab:vocablab /app/scripts/db-migrate.mjs

USER vocablab
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", ".output/server/index.mjs"]
