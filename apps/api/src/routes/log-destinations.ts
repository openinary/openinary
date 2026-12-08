import { Hono } from "hono";
import { parseLogDestination } from "@openinary/core/log-destination";
import type { AuthVariables } from "../middleware/auth";
import { apiKeyAuth, requirePermission } from "../middleware/auth";
import {
  createLogDestination,
  deleteLogDestination,
  LogDestinationError,
  listLogDestinations,
  retestLogDestination,
  updateLogDestination,
} from "../config/log-destinations";

/**
 * Where delivery logs go (Settings > Log export). Everything here is
 * settings:manage, reading included: the endpoints say where the instance's
 * traffic is sent. Header values go in and never come back out.
 */
const logDestinations = new Hono<AuthVariables>();

logDestinations.use("*", apiKeyAuth, requirePermission("settings:manage"));

const readBody = async (c: { req: { json: () => Promise<unknown> } }) => {
  const body = await c.req.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
};

/** A LogDestinationError is the user's to fix (422); anything else is ours. */
function failure(error: unknown) {
  if (error instanceof LogDestinationError) return { status: 422 as const, error: error.message };
  throw error;
}

logDestinations.get("/", async (c) => c.json({ destinations: await listLogDestinations() }));

logDestinations.post("/", async (c) => {
  const input = parseLogDestination(await readBody(c));
  if ("error" in input) return c.json({ error: input.error }, 400);
  try {
    return c.json({ destination: await createLogDestination(input) }, 201);
  } catch (error) {
    const { status, error: message } = failure(error);
    return c.json({ error: message }, status);
  }
});

logDestinations.patch("/:id", async (c) => {
  const change = parseLogDestination(await readBody(c), true);
  if ("error" in change) return c.json({ error: change.error }, 400);
  try {
    const destination = await updateLogDestination(c.req.param("id"), change);
    if (!destination) return c.json({ error: "Destination not found" }, 404);
    return c.json({ destination });
  } catch (error) {
    const { status, error: message } = failure(error);
    return c.json({ error: message }, status);
  }
});

logDestinations.post("/:id/test", async (c) => {
  try {
    if (!(await retestLogDestination(c.req.param("id")))) return c.json({ error: "Destination not found" }, 404);
    return c.json({ ok: true });
  } catch (error) {
    const { status, error: message } = failure(error);
    return c.json({ error: message }, status);
  }
});

logDestinations.delete("/:id", async (c) => {
  if (!(await deleteLogDestination(c.req.param("id")))) return c.json({ error: "Destination not found" }, 404);
  return c.body(null, 204);
});

export default logDestinations;
