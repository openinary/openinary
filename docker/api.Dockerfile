# Two stages: the first installs everything and builds, the second ships only
# the compiled API and its production dependencies. pnpm, the TypeScript
# sources and every devDependency stay behind in the build stage.

# Stage 1: build
FROM node:22.24.0-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS build

# Enable Corepack to use the pnpm version specified in package.json
RUN corepack enable && corepack prepare pnpm@10.13.1 --activate

WORKDIR /app

# Copy monorepo configuration files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
# The root manifest declares a patchedDependencies entry; pnpm reads the patch
# file even for a filtered install that never applies it.
COPY patches/ ./patches/

# The API's own workspace closure in full, every other package by manifest
# only: packages/dashboard alone carries 25 MB of demo media for the web build.
COPY packages/core/ ./packages/core/
COPY packages/shared/ ./packages/shared/
COPY packages/telemetry-schema/ ./packages/telemetry-schema/
COPY packages/cli/package.json ./packages/cli/
COPY packages/dashboard/package.json ./packages/dashboard/
COPY packages/design/package.json ./packages/design/
COPY packages/plans/package.json ./packages/plans/
COPY packages/registry/package.json ./packages/registry/
COPY packages/site/package.json ./packages/site/
COPY packages/ui/package.json ./packages/ui/

# Copy API
COPY apps/api/ ./apps/api/

# The build scripts run add-js-extensions.cjs.
COPY scripts/ ./scripts/

# --frozen-lockfile compares the lockfile against every workspace project, so
# the apps this image never builds still need their manifest present.
COPY apps/web/package.json ./apps/web/
COPY apps/marketing/package.json ./apps/marketing/
COPY apps/docs/package.json ./apps/docs/
COPY apps/telemetry/package.json ./apps/telemetry/
COPY apps/cloud/server/package.json ./apps/cloud/server/
COPY apps/cloud/web/package.json ./apps/cloud/web/
COPY apps/cloud/admin/package.json ./apps/cloud/admin/

# Filtered, and no `pnpm fetch` before it: fetch downloads everything the
# lockfile names, which since the monorepo merge means the Cloud apps and the
# marketing site too. This image needs the API's closure and nothing else.
RUN pnpm install --frozen-lockfile --filter api...

# "api..." builds the API after every workspace package it depends on.
RUN pnpm --filter api... build

# A self-contained copy of the API with its production dependencies only;
# the workspace packages it imports (core, shared, telemetry-schema) are
# copied in as built. Two trims, both runtime-neutral:
# - resolve-peers-from-workspace-root=false: otherwise better-auth's optional
#   peers resolve to whatever the workspace has (next, vitest, prisma,
#   typescript...), about 600 MB the API never loads. Versions still come
#   from the lockfile.
# - the musl builds of native packages (sharp, rolldown...): this image is
#   glibc, they can never load.
RUN pnpm --filter api deploy --legacy --prod \
      --config.resolve-peers-from-workspace-root=false --config.auto-install-peers=false \
      /prod/api && \
    rm -rf /prod/api/node_modules/.pnpm/*musl*

# Stage 2: a minimal ffmpeg, see scripts/build-ffmpeg.sh. Its own stage so
# the build cache keeps it across every code change.
FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS ffmpeg
COPY scripts/build-ffmpeg.sh /tmp/
RUN sh /tmp/build-ffmpeg.sh

# Stage 3: runtime
FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979

# Debian slim plus the node binary from the build stage (built on an older Debian,
# so its glibc requirement is met):
# the official node image's npm, yarn, corepack and C headers (~30 MB) have no
# use at runtime.
COPY --from=build /usr/local/bin/node /usr/local/bin/node
RUN groupadd --gid 1000 node && useradd --uid 1000 --gid node --shell /bin/bash --create-home node

# ffmpeg's runtime libraries (see scripts/build-ffmpeg.sh), sqlite3 for the
# backup and integrity commands the docs give, and jemalloc to avoid RSS bloat
# from glibc arena fragmentation under sharp/libvips and ffmpeg workloads.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libx264-164 libvpx9 libopus0 libdav1d7 sqlite3 libjemalloc2 && \
    rm -rf /var/lib/apt/lists/* && \
    ln -sf "$(dpkg -L libjemalloc2 | grep 'libjemalloc\.so\.2$')" /usr/lib/libjemalloc.so.2

COPY --from=ffmpeg /opt/ffmpeg /opt/ffmpeg
RUN ln -s /opt/ffmpeg/bin/ffmpeg /opt/ffmpeg/bin/ffprobe /usr/local/bin/ && ffmpeg -hide_banner -version | head -1

# Reduce glibc malloc arena fragmentation and preload jemalloc as the allocator
ENV MALLOC_ARENA_MAX=2
ENV LD_PRELOAD=/usr/lib/libjemalloc.so.2

WORKDIR /app

COPY --from=build /prod/api ./apps/api/
# The docs run `node /app/packages/shared/dist/scripts/sqlite-to-postgres.js`
# (configuration/database.mdx), the path images before the two-stage build had.
RUN mkdir -p /app/packages && ln -s /app/apps/api/node_modules/shared /app/packages/shared
COPY scripts/init-env.js scripts/init-env-wrapper.sh scripts/secure-db.js ./scripts/

# Writable dirs only (chown -R /app is prohibitively slow), then CRLF to LF in
# case the checkout was made on Windows.
RUN mkdir -p apps/api/cache apps/api/temp apps/api/public /app/data && \
    chown -R node:node apps/api/cache apps/api/temp apps/api/public /app/data && \
    sed -i 's/\r$//' /app/scripts/init-env-wrapper.sh

# Bake the image version for runtime consumers (telemetry, /api/version)
# when no IMAGE_TAG env var is provided (Railway, k8s, plain docker run).
ARG IMAGE_TAG="latest"
RUN echo "${IMAGE_TAG}" > /app/version.txt

# Defaults; docker-compose or the platform overrides them. An empty
# BETTER_AUTH_SECRET makes init-env.js reuse the one persisted on the data
# volume or generate it.
ENV BETTER_AUTH_SECRET=""
ENV BETTER_AUTH_URL="http://localhost:3000"
ENV MODE="api"
ENV DB_PATH="/app/data/auth.db"

# Switch to non-root user
USER node

# Expose port
EXPOSE 3000

WORKDIR /app/apps/api

# exec makes node PID 1, so `docker stop` reaches the server (SIGTERM) instead
# of a shell that never forwards it and gets killed after the grace period.
CMD ["/bin/sh", "-c", ". /app/scripts/init-env-wrapper.sh && node /app/scripts/secure-db.js && exec node dist/server.js"]
