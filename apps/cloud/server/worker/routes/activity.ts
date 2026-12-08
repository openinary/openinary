// GET /api/activity/deliveries.csv - Settings > Activity > Export CSV on the
// Logs tab: every delivery matching the tab's filters, straight from the
// Axiom delivery log, not just the page on screen. Streamed batch by batch,
// so a large export never sits whole in the Worker's memory.
//
// Under /api/* for its CORS policy (the dashboard's origins, credentials):
// the dashboard fetches it with its session cookie and saves the body.

import { readActivityPage } from "../activity.js";
import {
  activityFilters,
  CSV_HEADER,
  type Cursor,
  csvRow,
  decodeCursor,
  EXPORT_BATCH,
  EXPORT_MAX_ROWS,
} from "../lib/activity-query.js";
import { auth } from "../lib/auth.js";
import { listBuckets } from "../lib/bucket.js";
import { identityOfSession } from "../lib/identity.js";
import type { App } from "./tenant.js";

export function activityRoutes(app: App): void {
  app.get("/api/activity/deliveries.csv", async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session?.user) return c.json({ error: "Unauthorized" }, 401);
    const { accountId } = await identityOfSession(session);

    // Empty query parameters mean "no filter", as the tab sends them.
    const query = Object.fromEntries(
      Object.entries(c.req.query()).map(([k, v]) => [k, v === "" ? null : v]),
    );
    const parsed = activityFilters.safeParse(query);
    if (!parsed.success) {
      return c.json(
        {
          error: "Bad request",
          message: parsed.error.issues[0]?.message ?? "Invalid filters",
        },
        400,
      );
    }
    const filters = parsed.data;
    const names = new Map(
      (await listBuckets(accountId)).map((b) => [b.id, b.name]),
    );
    const bucketName = (id: string) => names.get(id) ?? "";
    const env = c.env;
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode(`${CSV_HEADER.join(",")}\r\n`));
        let cursor: Cursor | null = null;
        let written = 0;
        try {
          while (written < EXPORT_MAX_ROWS) {
            const page = await readActivityPage(
              env,
              accountId,
              filters,
              cursor,
              EXPORT_BATCH,
            );
            if (page.deliveries.length > 0) {
              controller.enqueue(
                encoder.encode(
                  `${page.deliveries.map((d) => csvRow(d, bucketName)).join("\r\n")}\r\n`,
                ),
              );
              written += page.deliveries.length;
            }
            cursor = decodeCursor(page.nextCursor);
            if (!cursor) break;
          }
        } catch (error) {
          console.error("%s", `Activity export failed for ${accountId}`, error);
          // Headers are gone by now: say so in the file rather than end it silently.
          controller.enqueue(
            encoder.encode(
              "# Export stopped early: the log could not be read. Try again.\r\n",
            ),
          );
        }
        controller.close();
      },
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="openinary-logs-${filters.period}-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
