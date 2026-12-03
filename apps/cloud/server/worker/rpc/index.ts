import { adminRouter } from "./admin.js";
import { agentRouter } from "./agent.js";
import { apiKeyRouter } from "./api-key.js";
import { homeRouter } from "./home.js";
import { mcpRouter } from "./mcp.js";
import { bucketRouter } from "./bucket.js";
import { teamRouter } from "./team.js";
import { billingRouter, usageRouter } from "./usage.js";

export const appRouter = {
  bucket: bucketRouter,
  apiKey: apiKeyRouter,
  usage: usageRouter,
  billing: billingRouter,
  team: teamRouter,
  agent: agentRouter,
  mcp: mcpRouter,
  home: homeRouter,
  // Only reachable by ADMIN_USER_ID (see adminProcedure); apps/cloud/admin is
  // its only client.
  admin: adminRouter,
};
export type AppRouter = typeof appRouter;
