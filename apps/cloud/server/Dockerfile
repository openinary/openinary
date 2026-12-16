# Two stages: the first installs everything and builds, the second ships only
# the compiled container code and its production dependencies. The image
# counts against the instance's 4 GB disk (wrangler.jsonc) and is pulled on
# every cold start, so every megabyte left behind here is one less there.

# Stage 1: build
FROM node:22.24.0-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS build

RUN corepack enable && corepack prepare pnpm@10.13.1 --activate

WORKDIR /app

# Built from the monorepo root, not apps/cloud/server (see wrangler.jsonc's
# image_build_context), so the install can see pnpm-lock.yaml and patches/.
# Installing from the app's package.json alone, as this used to, meant the one
# process that actually runs @openinary/core ran it *unpatched* - the atomic
# cache write and the "don't cache a transient S3 error as a 404" fixes existed
# only in local node_modules - and resolved its caret ranges fresh on every
# uncached build, which is how the container ended up a minor version behind
# the repo (core 1.2.0, streaming the original mid-transcode, long after 1.3.0
# replaced that with a 202). Since the merge core is a workspace dependency
# built from source below, so that drift is now impossible by construction.
#
# Manifests first, sources after: the install layer is then only invalidated by
# a dependency change, not by every edit to the server source.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY apps/cloud/server/package.json ./apps/cloud/server/
COPY packages/core/package.json ./packages/core/
COPY packages/design/package.json ./packages/design/
COPY packages/plans/package.json ./packages/plans/
COPY packages/site/package.json ./packages/site/
# Never imported here, but --frozen-lockfile compares the lockfile against
# every workspace project, and a missing one reads as "lockfile out of date".
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/marketing/package.json ./apps/marketing/
COPY apps/docs/package.json ./apps/docs/
COPY apps/telemetry/package.json ./apps/telemetry/
COPY apps/cloud/web/package.json ./apps/cloud/web/
COPY apps/cloud/admin/package.json ./apps/cloud/admin/
COPY packages/ui/package.json ./packages/ui/
COPY packages/dashboard/package.json ./packages/dashboard/
COPY packages/cli/package.json ./packages/cli/
COPY packages/registry/package.json ./packages/registry/
COPY packages/shared/package.json ./packages/shared/
COPY packages/telemetry-schema/package.json ./packages/telemetry-schema/
RUN pnpm install --frozen-lockfile --filter cloud-server...

# core ships as source in the workspace, so the container builds the exact
# revision this commit carries instead of resolving a published range.
COPY scripts/add-js-extensions.cjs ./scripts/
COPY packages/core ./packages/core
COPY packages/plans ./packages/plans
RUN pnpm --filter @openinary/core --filter @openinary/plans build
# Ships as TypeScript source (no build step); shared/ needs its types.
COPY packages/site ./packages/site

COPY apps/cloud/server ./apps/cloud/server
RUN pnpm --filter cloud-server run build

# A self-contained copy with production dependencies only, made the way
# docker/api.Dockerfile makes the API's (see the comment there for the two
# trims). dist/ is in the app's .gitignore, which deploy honours, so it is
# copied in after.
RUN pnpm --filter cloud-server deploy --legacy --prod \
      --config.resolve-peers-from-workspace-root=false --config.auto-install-peers=false \
      /prod/server && \
    rm -rf /prod/server/node_modules/.pnpm/*musl* && \
    cp -r apps/cloud/server/dist /prod/server/dist

# Stage 2: a minimal ffmpeg, see scripts/build-ffmpeg.sh. Its own stage so
# the build cache keeps it across every code change.
FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS ffmpeg
COPY scripts/build-ffmpeg.sh /tmp/
RUN sh /tmp/build-ffmpeg.sh

# Stage 3: runtime
FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e

# Debian slim plus the node binary from the build stage (same Debian release):
# the official node image's npm, yarn, corepack and C headers (~30 MB) have no
# use at runtime.
COPY --from=build /usr/local/bin/node /usr/local/bin/node

# ffmpeg's runtime libraries, see scripts/build-ffmpeg.sh.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libx264-164 libvpx7 libopus0 libdav1d6 \
  && rm -rf /var/lib/apt/lists/*

COPY --from=ffmpeg /opt/ffmpeg /opt/ffmpeg
RUN ln -s /opt/ffmpeg/bin/ffmpeg /opt/ffmpeg/bin/ffprobe /usr/local/bin/ && ffmpeg -hide_banner -version | head -1

COPY --from=build /prod/server /app/apps/cloud/server

WORKDIR /app/apps/cloud/server

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "dist/container/index.js"]
