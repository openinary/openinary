#!/usr/bin/env bash
# Cloud preprod: the current checkout deployed on a copy of prod data.
#
#   https://preprod-app.openinary.dev   dashboard  (Worker openinary-web-preprod)
#   https://preprod-cdn.openinary.dev   API + CDN  (Worker openinary-server-preprod)
#   https://preprod-admin.openinary.dev admin panel, to impersonate prod users
#                                       (Worker openinary-admin-preprod)
#
# Usage (from the repo root, Docker running):
#   scripts/preprod-cloud.sh data      # refresh the data from prod (DB + files)
#   scripts/preprod-cloud.sh files     # only copy the files missing from preprod
#   scripts/preprod-cloud.sh reseal    # external buckets readable by preprod (part of data)
#   scripts/preprod-cloud.sh deploy    # deploy this checkout to preprod (secrets included)
#   scripts/preprod-cloud.sh secrets   # only update the secrets (after editing .env.preprod)
#   scripts/preprod-cloud.sh all       # data, then deploy (first run)
#
# Data: the D1 database openinary-cloud-preprod is emptied and refilled from
# an export of openinary-cloud on every `data` run (prod is only read). Files
# are copied from the prod R2 bucket into openinary-cloud-storage-preprod; the
# prod bucket is only listed and read.
#
# Isolated from prod on purpose (see env.preprod in both wrangler.jsonc):
# no crons (no Autumn metering, no Loops lifecycle emails, no sign-in probe),
# Autumn sandbox key, no PostHog, no Telegram, no Attio, no Turnstile, no
# support widget, its own session cookie prefix. Customers that exist only in
# prod Autumn show up on the free plan in preprod.
#
# Needs: wrangler logged in, apps/cloud/server/.env (R2 keys, Autumn sandbox
# key).
set -euo pipefail

PROD_DB=openinary-cloud
PREPROD_DB=openinary-cloud-preprod
PROD_BUCKET=openinary-cloud-storage
PREPROD_BUCKET=openinary-cloud-storage-preprod

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SERVER="$ROOT/apps/cloud/server"
WEB="$ROOT/apps/cloud/web"
ADMIN="$ROOT/apps/cloud/admin"
PREPROD_ENV="$SERVER/.env.preprod" # gitignored, holds the preprod-only secrets

# Values from a dotenv file, without sourcing it (values hold & and quotes).
val() { grep -E "^$2=" "$1" 2>/dev/null | head -1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/'; }
wrangler() { (cd "$1" && shift && command npx --no wrangler "$@"); }

database() {
  echo "== Database: $PROD_DB -> $PREPROD_DB (prod is only read)"
  local tables dump load
  # Parents first; emptied in the reverse order, children first.
  tables="$(cd "$SERVER" && command npx --no tsx -e 'import("./shared/db/tables.ts").then((m) => console.log(m.TABLE_ORDER.join(" ")))')"
  dump="$(mktemp)"; load="$(mktemp)"; trap 'rm -f "$dump" "$load"' RETURN
  wrangler "$SERVER" d1 migrations apply "$PREPROD_DB" --env preprod --remote
  # shellcheck disable=SC2046
  wrangler "$SERVER" d1 export "$PROD_DB" --remote --no-schema --output "$dump" $(printf -- '--table %s ' $tables)
  { for t in $(echo "$tables" | tr ' ' '\n' | tail -r); do echo "DELETE FROM \"$t\";"; done
    cat "$dump"; } >"$load"
  wrangler "$SERVER" d1 execute "$PREPROD_DB" --env preprod --remote --yes --file "$load"
}

files() {
  echo "== Files: $PROD_BUCKET -> $PREPROD_BUCKET (prod is only read)"
  local s3=(--endpoint-url "$(val "$SERVER/.env" R2_ENDPOINT)" --region auto)
  export AWS_ACCESS_KEY_ID="$(val "$SERVER/.env" R2_ACCESS_KEY_ID)"
  export AWS_SECRET_ACCESS_KEY="$(val "$SERVER/.env" R2_SECRET_ACCESS_KEY)"
  # Object by object rather than `aws s3 sync`: R2 answers NotImplemented to
  # the tagging header sync sends on every copy. copy-object keeps the
  # metadata, and the list includes the empty "folder/" marker objects.
  # ponytail: keys already in preprod are skipped, not re-copied: fine while
  # stored files never change in place; reset the bucket if that changes.
  keys() { aws s3api list-objects-v2 --bucket "$1" "${s3[@]}" --query 'Contents[].Key' --output text |
    tr '\t' '\n' | grep -v '^None$' | LC_ALL=C sort || true; }
  local prod_keys preprod_keys; prod_keys="$(mktemp)"; preprod_keys="$(mktemp)"
  keys "$PROD_BUCKET" >"$prod_keys"; keys "$PREPROD_BUCKET" >"$preprod_keys"
  LC_ALL=C comm -13 "$prod_keys" "$preprod_keys" | tr '\n' '\0' |
    xargs -0 -n 1 -P 16 sh -c 'aws s3api delete-object --bucket "$1" --key "$3" --endpoint-url "$2" --region auto >/dev/null' _ \
      "$PREPROD_BUCKET" "${s3[1]}"
  echo "$(LC_ALL=C comm -23 "$prod_keys" "$preprod_keys" | wc -l | tr -d ' ') files to copy"
  LC_ALL=C comm -23 "$prod_keys" "$preprod_keys" | tr '\n' '\0' |
    xargs -0 -n 1 -P 16 sh -c 'aws s3api copy-object --copy-source "$1/$4" --bucket "$2" --key "$4" \
      --endpoint-url "$3" --region auto >/dev/null' _ "$PROD_BUCKET" "$PREPROD_BUCKET" "${s3[1]}"
  rm -f "$prod_keys" "$preprod_keys"
  echo "Data refreshed."
}

ensure_preprod_env() {
  if [ ! -f "$PREPROD_ENV" ]; then
    # Its own auth secret: prod sessions copied with the DB stay unusable here.
    printf 'BETTER_AUTH_SECRET=%s\n# Optional: CLOUDFLARE_EMAIL_TOKEN=... to receive sign-in codes by email.\n# Without it the code is printed in `wrangler tail --env preprod` (run in apps/cloud/server).\n' \
      "$(openssl rand -hex 32)" >"$PREPROD_ENV"
    echo "Created $PREPROD_ENV" >&2
  fi
}

# External buckets' keys are sealed with the prod auth secret (apps/cloud/server/.env
# holds it); preprod has its own, so they are sealed again for it and published
# in preprod's KV. See apps/cloud/server/scripts/preprod-reseal.ts.
reseal() {
  echo "== External buckets: keys sealed again for preprod"
  ensure_preprod_env
  local file; file="$(mktemp)"; trap 'rm -f "$file"' RETURN
  local updates; updates="$(mktemp)"
  wrangler "$SERVER" d1 execute "$PREPROD_DB" --env preprod --remote --json --command \
    "select id, endpoint, region, bucket_name, prefix, access_key_id, secret_enc from bucket where storage = 'external' and secret_enc is not null" |
    (cd "$SERVER" &&
      UPDATES_FILE="$updates" \
      PROD_SECRET="$(val .env BETTER_AUTH_SECRET)" \
      PREPROD_SECRET="$(val "$PREPROD_ENV" BETTER_AUTH_SECRET)" \
        command npx --no tsx scripts/preprod-reseal.ts) >"$file"
  if [ -s "$updates" ]; then
    wrangler "$SERVER" d1 execute "$PREPROD_DB" --env preprod --remote --yes --file "$updates"
  fi
  rm -f "$updates"
  wrangler "$SERVER" kv bulk put "$file" --binding BUCKET_OWNERS --env preprod --remote
}

secrets_json() {
  ensure_preprod_env
  local account
  account="$(wrangler "$SERVER" whoami 2>/dev/null | grep -oE '[0-9a-f]{32}' | head -1)"
  ACCOUNT="$account" \
    AUTH="$(val "$PREPROD_ENV" BETTER_AUTH_SECRET)" \
    MAIL="$(val "$PREPROD_ENV" CLOUDFLARE_EMAIL_TOKEN)" \
    AUTUMN="$(val "$SERVER/.env" AUTUMN_SECRET_KEY)" \
    ADMIN_ID="$(val "$PREPROD_ENV" ADMIN_USER_ID || true)" \
    PROD_ADMIN_ID="$(val "$SERVER/.env" ADMIN_USER_ID)" \
    R2_ID="$(val "$SERVER/.env" R2_ACCESS_KEY_ID)" \
    R2_KEY="$(val "$SERVER/.env" R2_SECRET_ACCESS_KEY)" \
    R2_URL="$(val "$SERVER/.env" R2_ENDPOINT)" \
    BUCKET="$PREPROD_BUCKET" node -e '
      const e = process.env;
      if (!e.AUTUMN.startsWith("am_sk_test_")) throw new Error("preprod needs the Autumn sandbox key (am_sk_test_)");
      const s = {
        BETTER_AUTH_SECRET: e.AUTH, AUTUMN_SECRET_KEY: e.AUTUMN,
        R2_ACCESS_KEY_ID: e.R2_ID, R2_SECRET_ACCESS_KEY: e.R2_KEY, R2_ENDPOINT: e.R2_URL,
        R2_BUCKET_NAME: e.BUCKET, CLOUDFLARE_ACCOUNT_ID: e.ACCOUNT,
      };
      if (e.MAIL) s.CLOUDFLARE_EMAIL_TOKEN = e.MAIL;
      // The prod admin account exists in the copied data: same id, same panel.
      // .env.preprod can name others (ADMIN_USER_ID=id1,id2), e.g. a test admin.
      const admins = e.ADMIN_ID || e.PROD_ADMIN_ID;
      if (admins) s.ADMIN_USER_ID = admins;
      process.stdout.write(JSON.stringify(s));
    '
}

secrets() { secrets_json | wrangler "$SERVER" secret bulk --env preprod; }

deploy() {
  echo "== Server -> openinary-server-preprod"
  # Secrets go up with the version: the Worker refuses to start without them.
  local file; file="$(mktemp)"; trap 'rm -f "$file"' RETURN
  secrets_json >"$file"
  wrangler "$SERVER" deploy --env preprod --secrets-file "$file"
  echo "== Dashboard -> openinary-web-preprod"
  # NEXT_PUBLIC_* are baked in at build time and win over .env.production.
  (cd "$WEB" &&
    NEXT_PUBLIC_SERVER_URL=https://preprod-cdn.openinary.dev \
    NEXT_PUBLIC_ADMIN_URL=https://preprod-admin.openinary.dev \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY= \
    NEXT_PUBLIC_COSSISTANT_API_KEY= \
      command npx --no opennextjs-cloudflare build &&
    command npx --no opennextjs-cloudflare deploy --env preprod)
  echo "== Admin -> openinary-admin-preprod"
  (cd "$ADMIN" &&
    NEXT_PUBLIC_SERVER_URL=https://preprod-cdn.openinary.dev \
    NEXT_PUBLIC_APP_URL=https://preprod-app.openinary.dev \
      command npx --no opennextjs-cloudflare build &&
    command npx --no opennextjs-cloudflare deploy --env preprod)
  echo "Preprod: https://preprod-app.openinary.dev (admin: https://preprod-admin.openinary.dev)"
}

case "${1:-}" in
  data) database && reseal && files ;;
  reseal) reseal ;;
  files) files ;;
  secrets) secrets ;;
  deploy) deploy ;;
  all) database && reseal && files && deploy ;;
  *) sed -n '2,15p' "$0"; exit 1 ;;
esac
