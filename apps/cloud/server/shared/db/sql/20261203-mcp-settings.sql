-- Settings > AI & MCP (dashboard v3.1): workspace switch and tool permissions,
-- the consent screen's bucket and terms, and the recent tool calls.
-- Additive only, applied by hand (drizzle-kit push would drop the oauth tables).

CREATE TABLE IF NOT EXISTS mcp_settings (
  account_id text PRIMARY KEY,
  allow_agents boolean NOT NULL DEFAULT true,
  disabled_tools text[] NOT NULL DEFAULT '{}'::text[],
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mcp_agent (
  id text PRIMARY KEY,
  account_id text NOT NULL,
  user_id text NOT NULL,
  client_id text NOT NULL,
  bucket_id text,
  terms_accepted_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mcp_agent_who ON mcp_agent (account_id, user_id, client_id);

CREATE TABLE IF NOT EXISTS mcp_call (
  id text PRIMARY KEY,
  account_id text NOT NULL,
  user_id text NOT NULL,
  client_id text NOT NULL,
  tool text NOT NULL,
  target text,
  ok boolean NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mcp_call_recent ON mcp_call (account_id, created_at);
