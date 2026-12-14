import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

const prefixes = ["NEXT_PUBLIC_", "IMAGE_TAG"];

export default defineConfig(({ mode }) => {
  // The monorepo's root .env, then this app's own (env.template), which wins.
  const env = {
    ...loadEnv(mode, fileURLToPath(new URL("../..", import.meta.url)), prefixes),
    ...loadEnv(mode, process.cwd(), prefixes),
  };
  const values: Record<string, string | undefined> = {
    // The Docker image builds with "/api", same origin behind its nginx.
    NEXT_PUBLIC_API_BASE_URL: env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3000",
    NEXT_PUBLIC_IMAGE_TAG: env.IMAGE_TAG || "latest",
    NEXT_PUBLIC_TRANSFORM_BASE_URL: env.NEXT_PUBLIC_TRANSFORM_BASE_URL,
    NEXT_PUBLIC_LOG_LEVEL: env.NEXT_PUBLIC_LOG_LEVEL,
  };
  // The code reads process.env.NEXT_PUBLIC_* as it did under Next: baked in here.
  const define = Object.fromEntries(
    Object.entries(values).map(([k, v]) => [`process.env.${k}`, JSON.stringify(v)]),
  );
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    define,
    server: {
      port: 3001,
      // What the Docker image's nginx does: Better Auth keeps its /api/auth
      // prefix on the API, every other /api route loses it.
      proxy: {
        "/api/auth": "http://127.0.0.1:3000",
        "/api": { target: "http://127.0.0.1:3000", rewrite: (p) => p.replace(/^\/api/, "") },
      },
    },
  };
});
