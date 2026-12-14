import { defineConfig } from "drizzle-kit";

// Generates the D1 migrations (`pnpm db:generate`); wrangler applies them
// (`wrangler d1 migrations apply openinary-cloud --local|--remote`).
export default defineConfig({
  schema: "./shared/db/schema",
  out: "./shared/db/migrations",
  dialect: "sqlite",
});
