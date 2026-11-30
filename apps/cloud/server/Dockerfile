FROM node:22-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*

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

WORKDIR /app/apps/cloud/server

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "dist/container/index.js"]
