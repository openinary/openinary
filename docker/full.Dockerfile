# Multi-stage build for a monolithic image containing API, Web, and Nginx

# Stage 1: Build API
FROM node:22.24.0-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS api-builder
RUN corepack enable && corepack prepare pnpm@10.13.1 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The root manifest declares a patchedDependencies entry; pnpm reads the patch
# file even for a filtered install that never applies it.
COPY patches/ ./patches/

# The API's own workspace closure in full, every other package by manifest
# only: packages/dashboard alone carries 25 MB of demo media for the web stage below.
COPY packages/core/ ./packages/core/
COPY packages/shared/ ./packages/shared/
COPY packages/telemetry-schema/ ./packages/telemetry-schema/
COPY packages/cli/package.json ./packages/cli/
COPY packages/dashboard/package.json ./packages/dashboard/
COPY packages/plans/package.json ./packages/plans/
COPY packages/registry/package.json ./packages/registry/
COPY packages/site/package.json ./packages/site/
COPY packages/ui/package.json ./packages/ui/
COPY scripts/ ./scripts/
COPY apps/api/ ./apps/api/
COPY apps/web/package.json ./apps/web/
# --frozen-lockfile compares the lockfile against every workspace project, so
# the apps this stage never builds still need their manifest present.
COPY apps/marketing/package.json ./apps/marketing/
COPY apps/docs/package.json ./apps/docs/
COPY apps/telemetry/package.json ./apps/telemetry/
COPY apps/cloud/server/package.json ./apps/cloud/server/
COPY apps/cloud/web/package.json ./apps/cloud/web/
COPY apps/cloud/admin/package.json ./apps/cloud/admin/

# Install only the workspace dependencies needed for shared + api (dev + prod)
# for build. No `pnpm fetch` first: it downloads everything the lockfile names,
# which since the monorepo merge means the Cloud apps and the marketing site.
RUN pnpm install --filter shared... --filter api... --frozen-lockfile

# "api..." builds the API after every workspace package it depends on.
RUN pnpm --filter api... build

# A self-contained copy of the API with its production dependencies only, the
# same way docker/api.Dockerfile makes it (see the comment there for the two
# trims).
RUN pnpm --filter api deploy --legacy --prod \
      --config.resolve-peers-from-workspace-root=false --config.auto-install-peers=false \
      /prod/api && \
    rm -rf /prod/api/node_modules/.pnpm/*musl*

# Stage 2: Build Web
FROM node:22.24.0-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS web-builder
ARG NEXT_PUBLIC_API_BASE_URL="/api"
ARG IMAGE_TAG="latest"
RUN apt-get update && apt-get install -y --no-install-recommends openssl && \
    rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.13.1 --activate

WORKDIR /app

COPY pnpm-workspace.yaml ./
COPY package.json ./
COPY pnpm-lock.yaml ./
COPY patches/ ./patches/

COPY packages/ ./packages/
COPY scripts/ ./scripts/
COPY apps/web/ ./apps/web/
COPY apps/api/package.json ./apps/api/
# --frozen-lockfile compares the lockfile against every workspace project, so
# the apps this stage never builds still need their manifest present.
COPY apps/marketing/package.json ./apps/marketing/
COPY apps/docs/package.json ./apps/docs/
COPY apps/telemetry/package.json ./apps/telemetry/
COPY apps/cloud/server/package.json ./apps/cloud/server/
COPY apps/cloud/web/package.json ./apps/cloud/web/
COPY apps/cloud/admin/package.json ./apps/cloud/admin/

# Filtered for the same reason as the API stage above.
RUN pnpm install --filter web... --frozen-lockfile --prod=false

# "web^..." builds every workspace package web depends on; web itself
# builds below, once its env is set.
RUN pnpm --filter "web^..." build

ENV NODE_ENV=production
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}
RUN mkdir -p /app/apps/web/public && cp /app/apps/web/src/app/favicon.ico /app/apps/web/public/favicon.ico
RUN pnpm --filter web build
# The standalone server's traced node_modules carry sharp's musl builds too;
# the final image is glibc, they can never load.
RUN rm -rf /app/apps/web/.next/standalone/node_modules/.pnpm/*musl*

# Stage 3: a minimal ffmpeg, see scripts/build-ffmpeg.sh. Its own stage so
# the build cache keeps it across every code change.
FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS ffmpeg
COPY scripts/build-ffmpeg.sh /tmp/
RUN sh /tmp/build-ffmpeg.sh

# Stage 4: Final monolithic image
FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e

# Debian slim plus the node binary from the build stage (same Debian release):
# the official node image's npm, yarn, corepack and C headers (~30 MB) have no
# use at runtime.
COPY --from=api-builder /usr/local/bin/node /usr/local/bin/node
RUN groupadd --gid 1000 node && useradd --uid 1000 --gid node --shell /bin/bash --create-home node
# Runtime args only - will be overridden by docker-compose environment
ARG NEXT_PUBLIC_API_BASE_URL="/api"
ARG IMAGE_TAG="latest"

# nginx and supervisor run the three processes, ffmpeg's runtime libraries
# (see scripts/build-ffmpeg.sh), sqlite3 for the backup and integrity commands
# the docs give, and jemalloc, which replaces glibc malloc to avoid RSS bloat
# from arena fragmentation under sharp/libvips and ffmpeg workloads (freed
# memory not returned to the OS)
RUN apt-get update && apt-get install -y --no-install-recommends \
      nginx supervisor libx264-164 libvpx7 libopus0 libdav1d6 sqlite3 libjemalloc2 && \
    rm -rf /var/lib/apt/lists/* && \
    ln -sf "$(dpkg -L libjemalloc2 | grep 'libjemalloc\.so\.2$')" /usr/lib/libjemalloc.so.2

COPY --from=ffmpeg /opt/ffmpeg /opt/ffmpeg
RUN ln -s /opt/ffmpeg/bin/ffmpeg /opt/ffmpeg/bin/ffprobe /usr/local/bin/ && ffmpeg -hide_banner -version | head -1

# Reduce glibc malloc arena fragmentation and preload jemalloc as the allocator for
# all supervised processes (api, web)
ENV MALLOC_ARENA_MAX=2
ENV LD_PRELOAD=/usr/lib/libjemalloc.so.2

WORKDIR /app

# Copy the API with its production dependencies
COPY --from=api-builder /prod/api ./apps/api/
# The docs run `node /app/packages/shared/dist/scripts/sqlite-to-postgres.js`
# (configuration/database.mdx), the path images before the two-stage build had.
RUN mkdir -p /app/packages && ln -s /app/apps/api/node_modules/shared /app/packages/shared

# Copy Web built files (standalone mode)
COPY --from=web-builder /app/apps/web/.next/standalone /app/web-standalone
COPY --from=web-builder /app/apps/web/.next/static /app/web-standalone/apps/web/.next/static
COPY --from=web-builder /app/apps/web/public /app/web-standalone/apps/web/public

# Copy the startup scripts
COPY scripts/init-env.js scripts/init-env-wrapper.sh scripts/secure-db.js ./scripts/

# Write version file at build time (ARG is available here)
RUN echo "${IMAGE_TAG}" > /app/version.txt && \
    echo "Build-time IMAGE_TAG: ${IMAGE_TAG}" && \
    cat /app/version.txt

# Create necessary directories with proper ownership (ciblé uniquement sur les répertoires d'écriture)
RUN mkdir -p /app/apps/api/cache /app/apps/api/public /app/data /app/web-standalone/data /var/log/supervisor && \
    chown -R node:node /app/apps/api/cache /app/apps/api/public /app/data /app/web-standalone/data

# CRLF to LF, in case the checkout was made on Windows
RUN chmod +x /app/scripts/init-env-wrapper.sh && \
    sed -i 's/\r$//' /app/scripts/init-env-wrapper.sh

# Copy nginx configuration
COPY docker/nginx.conf /etc/nginx/nginx.conf

# Create supervisor configuration
COPY docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf

# Expose port
EXPOSE 3000

ENV NODE_ENV=production
# With an empty BETTER_AUTH_SECRET, init-env.js reuses the one persisted on
# the data volume or generates it.
ENV BETTER_AUTH_SECRET=""
# BETTER_AUTH_URL is left to runtime so the same image deploys anywhere.
ENV NEXT_PUBLIC_API_BASE_URL="${NEXT_PUBLIC_API_BASE_URL}"
ENV MODE="fullstack"
ENV DB_PATH="/app/data/auth.db"

# The wrapper is sourced so the secret it settles on reaches supervisord.
CMD ["/bin/sh", "-c", ". /app/scripts/init-env-wrapper.sh && cd /app && node scripts/secure-db.js && exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf"]

