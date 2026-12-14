import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv, type Plugin } from "vite";

import { gate } from "./worker";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "NEXT_PUBLIC_");
  // `vite dev` defaults to the local stack (server on 3100, customer app on
  // 3101) so an admin started without .env never sends mutations to
  // production. Builds default to production (and must match the gate's
  // vars in wrangler.jsonc). .env files and the shell still win.
  const dev = command === "serve";
  // Same API as the customer dashboard; this origin must be the server's
  // ADMIN_ORIGIN or its cookies and CORS preflights are rejected.
  env.NEXT_PUBLIC_SERVER_URL ??= dev ? "http://localhost:3100" : "https://cdn.openinary.dev";
  // Where a signed-out visitor is sent: the session cookie is scoped to
  // ".openinary.dev", so signing in on the customer app signs in here too.
  env.NEXT_PUBLIC_APP_URL ??= dev ? "http://localhost:3101" : "https://app.openinary.dev";

  // The Worker's gate on `vite dev` page loads (Vite's own module requests
  // carry nothing account-specific).
  const devGate: Plugin = {
    name: "admin-gate",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.headers.accept?.includes("text/html")) return next();
        const refused = await gate(
          new Request(`http://localhost${req.url}`, { headers: { cookie: req.headers.cookie ?? "" } }),
          { SERVER_URL: env.NEXT_PUBLIC_SERVER_URL, APP_URL: env.NEXT_PUBLIC_APP_URL },
        );
        if (!refused) return next();
        res.statusCode = refused.status;
        refused.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(await refused.text());
      });
    },
  };

  return {
    plugins: [react(), tailwindcss(), devGate],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    // The code reads process.env.NEXT_PUBLIC_* (the names scripts/preprod-cloud.sh
    // sets): baked in here, as Next did.
    define: Object.fromEntries(
      Object.entries(env).map(([k, v]) => [`process.env.${k}`, JSON.stringify(v)]),
    ),
    server: { port: 3102 },
    preview: { port: 3102 },
  };
});
