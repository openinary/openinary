// The media container's database, answered inside the Worker. The container
// has no D1 binding; MediaContainer routes its requests to
// http://db.internal/ here (static outboundByHost in worker/container.ts).
// Only that container's own outbound traffic reaches this handler: there is
// no public route, so no secret either.

import { and, eq, gte, inArray, isNotNull, isNull, lt, or } from "drizzle-orm";
import type { ContainerDbRequest, ExternalBucketRow } from "../shared/container-db.js";
import { bindDb, db } from "../shared/db/index.js";
import { bucket } from "../shared/db/schema/bucket.js";
import { videoJob } from "../shared/db/schema/video-job.js";
import { meterJob } from "../shared/video-metering.js";

export async function containerDb(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  bindDb(env.DB);
  const body = (await request.json()) as ContainerDbRequest;
  // A throw here reaches the container as an opaque "internal error".
  try {
    return await answer(body);
  } catch (error) {
    console.error(`db.internal ${body.op} failed`, error);
    return new Response(String(error), { status: 500 });
  }
}

async function answer(body: ContainerDbRequest): Promise<Response> {
  switch (body.op) {
    case "hydrate":
      return Response.json(
        await db
          .select()
          .from(videoJob)
          .where(or(isNull(videoJob.completedAt), gte(videoJob.completedAt, body.completedSince))),
      );
    case "upsert": {
      // meteredAt is never in the payload, so an upsert can't un-bill a job.
      const { id, ...rest } = body.job;
      await db
        .insert(videoJob)
        .values(body.job)
        .onConflictDoUpdate({ target: videoJob.id, set: rest });
      return Response.json({ ok: true });
    }
    case "delete":
      await db.delete(videoJob).where(eq(videoJob.id, body.id));
      return Response.json({ ok: true });
    case "deleteFile":
      await db.delete(videoJob).where(eq(videoJob.filePath, body.filePath));
      return Response.json({ ok: true });
    case "retention": {
      const expired = db
        .select({ id: videoJob.id })
        .from(videoJob)
        .where(and(isNotNull(videoJob.completedAt), lt(videoJob.completedAt, body.completedBefore)))
        .limit(body.limit);
      await db.delete(videoJob).where(inArray(videoJob.id, expired));
      return Response.json({ ok: true });
    }
    case "meter":
      await meterJob(db, body.job);
      return Response.json({ ok: true });
    case "bucket": {
      const [row] = await db
        .select({
          id: bucket.id,
          storage: bucket.storage,
          provider: bucket.provider,
          endpoint: bucket.endpoint,
          region: bucket.region,
          bucketName: bucket.bucketName,
          prefix: bucket.prefix,
          accessKeyId: bucket.accessKeyId,
          secretEnc: bucket.secretEnc,
        })
        .from(bucket)
        .where(eq(bucket.id, body.id));
      return Response.json((row ?? null) satisfies ExternalBucketRow | null);
    }
    default:
      return new Response("Unknown op", { status: 400 });
  }
}
