FROM node:22-alpine@sha256:16e22a550f3863206a3f701448c45f7912c6896a62de43add43bb9c86130c3e2

ARG FIXTURE_VERSION=v1
ARG SOURCE_REPOSITORY=https://github.com/stianfro/minato-user-testing-fixtures

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src

ENV FIXTURE_VERSION=${FIXTURE_VERSION}
ENV NODE_ENV=production
ENV PORT=8080

LABEL org.opencontainers.image.source=${SOURCE_REPOSITORY}
LABEL org.opencontainers.image.version=${FIXTURE_VERSION}
LABEL org.opencontainers.image.licenses=MIT
LABEL org.opencontainers.image.description="Bounded probe for black-box Minato tests"

EXPOSE 8080
USER node
HEALTHCHECK --interval=10s --timeout=2s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:${PORT}/healthz || exit 1
CMD ["node", "src/index.js"]
