import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { envStyle } from "env.style/vite";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "NEXT_PUBLIC_");
  // The dashboard asserts NEXT_PUBLIC_SERVER_URL non-null and .env.production
  // is gitignored, so a fresh clone needs a default: builds talk to
  // production, `vite dev` to the local server. .env files still win.
  env.NEXT_PUBLIC_SERVER_URL ??=
    command === "serve" ? "http://localhost:3100" : "https://cdn.openinary.dev";
  // The code still reads process.env.NEXT_PUBLIC_* (the names wrangler.jsonc
  // and scripts/preprod-cloud.sh set): baked in here, as Next did. Unset ones
  // become undefined rather than a ReferenceError on `process`.
  const keys = [
    "NEXT_PUBLIC_SERVER_URL",
    "NEXT_PUBLIC_ADMIN_URL",
    "NEXT_PUBLIC_COSSISTANT_API_KEY",
    "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
    ...Object.keys(env),
  ];
  return {
    plugins: [
      react(),
      tailwindcss(),
      envStyle({ color: { development: "#3b82f6", preview: "#f59e0b", staging: "#6b7280" } }),
    ],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    define: Object.fromEntries(keys.map((k) => [`process.env.${k}`, JSON.stringify(env[k])])),
    // worker.ts proxies PostHog in production; same routes for `vite dev`.
    server: {
      port: 3101,
      proxy: {
        "^/ingest/(static|array)/": {
          target: "https://eu-assets.i.posthog.com",
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/ingest/, ""),
        },
        "/ingest": {
          target: "https://eu.i.posthog.com",
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/ingest/, ""),
        },
      },
    },
  };
});
