// The MCP server's tools (worker/mcp/server.ts registers them), with the
// wording Settings > AI & MCP shows. DB-free, so the permission check on
// media routes and the rpc share one list.

export const MCP_TOOLS = [
  { name: "get_account", label: "Read account values", kind: "read" },
  { name: "list_files", label: "List files", kind: "read" },
  { name: "get_file", label: "Get a file and its URL", kind: "read" },
  { name: "create_upload_url", label: "Upload files", kind: "write" },
  { name: "create_folder", label: "Create folders", kind: "write" },
  { name: "move", label: "Move files and folders", kind: "write" },
  { name: "rename", label: "Rename files and folders", kind: "write" },
  { name: "delete", label: "Delete files and folders", kind: "delete" },
] as const;

export type McpToolName = (typeof MCP_TOOLS)[number]["name"];

export const isMcpTool = (name: string): name is McpToolName =>
  MCP_TOOLS.some((t) => t.name === name);

/**
 * The tool a media REST request stands for when an agent's token makes it
 * (lib/identity.ts), so switching a tool off can't be sidestepped over HTTP.
 */
export function toolForRequest(method: string, pathname: string): McpToolName {
  const m = method.toUpperCase();
  if (m === "GET" || m === "HEAD")
    return pathname.startsWith("/download") ? "get_file" : "list_files";
  if (m === "DELETE") return "delete";
  if (m === "PATCH") return "rename";
  if (pathname.startsWith("/upload/createfolder")) return "create_folder";
  if (pathname.startsWith("/upload")) return "create_upload_url";
  // POST /storage/*/move, /copy, /thumbnail, stats and cache: all changes.
  return "move";
}
