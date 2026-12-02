import { randomUUID } from "node:crypto";
import { ORPCError } from "@orpc/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../../shared/db/index.js";
import { bucket, bucketEnvironment } from "../../shared/db/schema/bucket.js";
import { assertOwnsBucket } from "./bucket.js";

// Environments are labels an account files its buckets under. Like buckets,
// ownership is checked here (every query filters by userId), not by an FK.

export type Environment = { id: string; name: string; color: string };

/** More would not fit the tabs above the buckets table. */
export const ENVIRONMENT_LIMIT = 20;

const columns = {
  id: bucketEnvironment.id,
  name: bucketEnvironment.name,
  color: bucketEnvironment.color,
};

export function listEnvironments(userId: string): Promise<Environment[]> {
  return db
    .select(columns)
    .from(bucketEnvironment)
    .where(eq(bucketEnvironment.userId, userId))
    .orderBy(asc(bucketEnvironment.createdAt));
}

async function assertOwnsEnvironment(userId: string, id: string): Promise<void> {
  const [row] = await db
    .select({ id: bucketEnvironment.id })
    .from(bucketEnvironment)
    .where(and(eq(bucketEnvironment.id, id), eq(bucketEnvironment.userId, userId)));
  if (!row) throw new ORPCError("NOT_FOUND", { message: "Environment not found" });
}

/** Two environments of one account can't share a name, whatever its case. */
async function assertNameFree(userId: string, name: string, except?: string): Promise<void> {
  const taken = (await listEnvironments(userId)).some(
    (e) => e.id !== except && e.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) throw new ORPCError("CONFLICT", { message: `“${name}” already exists` });
}

export async function createEnvironment(
  userId: string,
  input: { name: string; color: string },
): Promise<Environment> {
  const existing = await listEnvironments(userId);
  if (existing.length >= ENVIRONMENT_LIMIT) {
    throw new ORPCError("FORBIDDEN", {
      message: `An account can have up to ${ENVIRONMENT_LIMIT} environments.`,
    });
  }
  await assertNameFree(userId, input.name);
  const [row] = await db
    .insert(bucketEnvironment)
    .values({ id: randomUUID(), userId, ...input })
    .returning(columns);
  return row;
}

export async function updateEnvironment(
  userId: string,
  id: string,
  input: { name?: string; color?: string },
): Promise<void> {
  await assertOwnsEnvironment(userId, id);
  if (input.name) await assertNameFree(userId, input.name, id);
  await db
    .update(bucketEnvironment)
    .set(input)
    .where(and(eq(bucketEnvironment.id, id), eq(bucketEnvironment.userId, userId)));
}

/** Its buckets stay, without an environment. */
export async function deleteEnvironment(userId: string, id: string): Promise<void> {
  await assertOwnsEnvironment(userId, id);
  await db
    .update(bucket)
    .set({ environmentId: null })
    .where(and(eq(bucket.userId, userId), eq(bucket.environmentId, id)));
  await db
    .delete(bucketEnvironment)
    .where(and(eq(bucketEnvironment.id, id), eq(bucketEnvironment.userId, userId)));
}

export async function setBucketEnvironment(
  userId: string,
  bucketId: string,
  environmentId: string | null,
): Promise<void> {
  await assertOwnsBucket(userId, bucketId);
  if (environmentId) await assertOwnsEnvironment(userId, environmentId);
  await db
    .update(bucket)
    .set({ environmentId })
    .where(and(eq(bucket.id, bucketId), eq(bucket.userId, userId)));
}

/** Account deletion, after its buckets are gone. */
export async function deleteAccountEnvironments(userId: string): Promise<void> {
  await db.delete(bucketEnvironment).where(eq(bucketEnvironment.userId, userId));
}
