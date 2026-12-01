# @openinary registry

The shadcn/ui registry for Openinary components. Source lives here; the built
JSON is written to `apps/marketing/public/r` (generated, not committed) and
served at `https://openinary.dev/r/{name}.json`.

## Items

| Item                       | Type           | Installs to                    |
| -------------------------- | -------------- | ------------------------------ |
| `@openinary/file-uploader` | registry:block | `components/openinary/` + hook |
| `@openinary/upload-token`  | registry:lib   | `lib/upload-token.ts` (server) |
| `@openinary/openinary-media` | registry:block | `components/openinary/` + hook |

## Consumer usage

Add the namespace to `components.json`, then install:

```json
{
  "registries": {
    "@openinary": "https://openinary.dev/r/{name}.json"
  }
}
```

```bash
pnpm dlx shadcn@latest add @openinary/file-uploader
pnpm dlx shadcn@latest add @openinary/upload-token
pnpm dlx shadcn@latest add @openinary/openinary-media
```

Full guides: <https://openinary.dev/docs/guides/file-uploader>,
<https://openinary.dev/docs/guides/media-components>

## Development

```bash
pnpm --filter registry type-check    # type-check the source (uses local stubs)
pnpm --filter registry registry:build # rebuild apps/marketing/public/r from registry.json
```

- `src/file-uploader/`, the component (`file-uploader.tsx`) and upload engine
  hook (`use-file-upload.ts`). Imports use consumer aliases (`@/components/ui/*`,
  `@/lib/utils`) that the shadcn CLI rewrites on install.
- `src/media/`, `<OpeninaryImage>` and `<OpeninaryVideo>`, their shared
  `media-status-overlay.tsx`, and the `useOpeninaryMedia` hook that waits out
  a `202` (see `packages/core/src/eta.ts` for the headers it reads).
- `src/upload-token/upload-token.ts`, thin client for `POST /upload/sign`
  (`apps/api/src/routes/upload.ts`). It does not compute any signature itself,
  Openinary does, via `packages/core/src/utils/signature.ts` (on top of
  `packages/core/src/url/hmac.ts`), so there is
  nothing to keep byte-compatible here.
- `src/stubs/`, type-check-only stand-ins for the consumer's shadcn components;
  **not** part of the registry output.

The built output is not committed: `apps/marketing`'s `prebuild` runs
`registry:build`, so `public/r` is regenerated from source on every build
and deploy.
