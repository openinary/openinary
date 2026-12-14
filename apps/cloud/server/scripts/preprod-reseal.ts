// scripts/preprod-cloud.sh's "reseal" step. External buckets keep their secret
// key sealed with BETTER_AUTH_SECRET, and preprod runs with its own secret, so
// the copied rows could not be opened there: every transform of an external
// bucket's file failed. This opens each one with the prod secret and seals it
// again with preprod's. It writes the UPDATEs for the preprod D1 to
// UPDATES_FILE and prints the connections for preprod's BUCKET_OWNERS KV
// (the prod KV is not copied) as JSON, the way connecting a bucket publishes
// them. Never prints a key.
//
// Stdin: the --json output of `wrangler d1 execute openinary-cloud-preprod`
// selecting the external buckets (see the script). Env: UPDATES_FILE,
// PROD_SECRET, PREPROD_SECRET.

import { readFileSync, writeFileSync } from "node:fs";
import { openSecret, sealSecret } from "../shared/bucket-secrets.js";
import { endpointOf, normalizePrefix, type SealedConnection } from "../shared/external-connection.js";

const { UPDATES_FILE, PROD_SECRET, PREPROD_SECRET } = process.env;
if (!UPDATES_FILE || !PROD_SECRET || !PREPROD_SECRET) throw new Error("UPDATES_FILE, PROD_SECRET, PREPROD_SECRET");

type Row = {
  id: string;
  endpoint: string | null;
  region: string | null;
  bucket_name: string;
  prefix: string | null;
  access_key_id: string;
  secret_enc: string;
};
const rows = (JSON.parse(readFileSync(0, "utf8")) as { results: Row[] }[])[0]?.results ?? [];

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
const updates: string[] = [];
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
  if (secretEnc !== row.secret_enc) {
    updates.push(`UPDATE bucket SET secret_enc = ${quote(secretEnc)} WHERE id = ${quote(row.id)};`);
  }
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
writeFileSync(UPDATES_FILE, updates.join("\n"));
process.stdout.write(JSON.stringify(entries));
console.error(`${entries.length} external bucket(s) resealed for preprod`);
