# web

The self-hosted Openinary dashboard: a static React app (Vite, TanStack Router)
for browsing media, managing API keys and watching the video queue. Everything
it shows comes from `apps/api` over HTTP, sign-in included: the API serves
Better Auth at `/api/auth`, first-run setup and the version check.

Most of the interface comes from [`@openinary/ui`](../../packages/ui). Fix a
component there and it lands here and in the Cloud dashboard at once.

## Develop

From the repo root, which starts the API on 3000 and this app on 3001:

```bash
pnpm dev
```

Or this app alone, assuming an API is already running:

```bash
pnpm dev:web
```

Then open <http://localhost:3001>. Port 3000 is the API, not the dashboard.

On a fresh database the app redirects to `/setup` to create the first admin
account. See [Local Development](https://openinary.dev/docs/local-development)
for the full setup.

## Layout

```bash
src/
├── router.tsx        # Every route and its redirects
├── pages/            # Login, setup, invite, Get started home, queue inspector
├── components/       # Shell, sidebar, settings tabs, the @openinary/dashboard adapter
└── lib/nav.tsx       # next/navigation's API over TanStack Router, for shared code
```

In development Vite forwards `/api` to the API on 3000 the way nginx does in
the Docker image: `/api/auth/*` as is, every other `/api/*` without the prefix.

## Environment

`NEXT_PUBLIC_API_BASE_URL` is baked in at build time (`vite.config.ts`): `/api`
in the bundled `full` Docker image, where nginx serves this app and proxies the
API under that path. Auth variables belong to the API. See
[Server Configuration](https://openinary.dev/docs/configuration/server).
