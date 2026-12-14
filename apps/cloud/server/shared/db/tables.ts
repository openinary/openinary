// Every table, parents before children: D1 enforces the foreign keys, so a
// copy inserts in this order and an emptying deletes in the reverse one
// (scripts/preprod-cloud.sh, scripts/neon-to-d1.ts). A new table goes here
// too; neon-to-d1.test.ts fails until it does.
export const TABLE_ORDER = [
  "user",
  "session",
  "account",
  "verification",
  "apikey",
  "organization",
  "member",
  "invitation",
  "jwks",
  "oauth_client",
  "oauth_resource",
  "oauth_client_resource",
  "oauth_refresh_token",
  "oauth_access_token",
  "oauth_consent",
  "oauth_client_assertion",
  "bucket",
  "bucket_environment",
  "mcp_settings",
  "mcp_agent",
  "mcp_call",
  "media_duration",
  "video_job",
  "workspace_event",
];
