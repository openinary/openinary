import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * The real dashboard with a sample workspace instead of a server (src/demo),
 * built into the marketing site, which shows it in an iframe at /demo.
 */
export default defineConfig({
  base: "/demo/",
  publicDir: false,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: "@/components/support", replacement: at("./src/demo/support.ts") },
      { find: /^posthog-js$/, replacement: at("./src/demo/posthog.ts") },
      { find: "@", replacement: at("./src") },
    ],
  },
  define: {
    "process.env.NEXT_PUBLIC_SERVER_URL": JSON.stringify("https://cdn.openinary.dev"),
    "process.env.NEXT_PUBLIC_ADMIN_URL": "undefined",
    "process.env.NEXT_PUBLIC_COSSISTANT_API_KEY": "undefined",
    "process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY": "undefined",
  },
  build: {
    outDir: at("../../marketing/public/demo"),
    emptyOutDir: true,
    rollupOptions: { input: at("./demo.html") },
  },
});
