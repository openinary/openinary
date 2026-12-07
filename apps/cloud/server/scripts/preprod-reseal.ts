// scripts/preprod-cloud.sh's "reseal" step. External buckets keep their secret
// key sealed with BETTER_AUTH_SECRET, and preprod runs with its own secret, so
// the copied rows could not be opened there: every transform of an external
// bucket's file failed. This opens each one with the prod secret, seals it
// again with preprod's, writes the row back and publishes the connection in
// preprod's BUCKET_OWNERS KV (the prod KV is not copied), the way connecting a
// bucket does. Prints the KV entries as JSON for the script to upload; never
// prints a key.
//
// Env: DATABASE_URL (the preprod branch), PROD_SECRET, PREPROD_SECRET.

import { neon } from "@neondatabase/serverless";
import { openSecret, sealSecret } from "../shared/bucket-secrets.js";
import { endpointOf, normalizePrefix, type SealedConnection } from "../shared/external-connection.js";

const { DATABASE_URL, PROD_SECRET, PREPROD_SECRET } = process.env;
if (!DATABASE_URL || !PROD_SECRET || !PREPROD_SECRET) throw new Error("DATABASE_URL, PROD_SECRET, PREPROD_SECRET");
if (DATABASE_URL.includes("ep-winter-lake")) throw new Error("That is the prod database");

const sql = neon(DATABASE_URL);
const rows = (await sql`
  select id, endpoint, region, bucket_name, prefix, access_key_id, secret_enc
  from bucket where storage = 'external' and secret_enc is not null`) as {
  id: string;
  endpoint: string | null;
  region: string | null;
  bucket_name: string;
  prefix: string | null;
  access_key_id: string;
  secret_enc: string;
}[];

const entries: { key: string; value: string }[] = [];
for (const row of rows) {
  let secretEnc: string;
  try {
    secretEnc = await sealSecret(await openSecret(row.secret_enc, row.id, PROD_SECRET), row.id, PREPROD_SECRET);
  } catch {
    // Already resealed by an earlier run, or never openable: leave it.
    try {
      await openSecret(row.secret_enc, row.id, PREPROD_SECRET);
      secretEnc = row.secret_enc;
    } catch {
      console.error(`skipped ${row.id}: its key opens with neither secret`);
      continue;
    }
  }
  if (secretEnc !== row.secret_enc) await sql`update bucket set secret_enc = ${secretEnc} where id = ${row.id}`;
  const sealed: SealedConnection = {
    bucketId: row.id,
    endpoint: endpointOf(row),
    region: row.region ?? "us-east-1",
    bucketName: row.bucket_name,
    prefix: normalizePrefix(row.prefix),
    accessKeyId: row.access_key_id,
    secretEnc,
  };
  entries.push({ key: `storage:${row.id}`, value: JSON.stringify(sealed) });
}
process.stdout.write(JSON.stringify(entries));
console.error(`${entries.length} external bucket(s) resealed for preprod`);
