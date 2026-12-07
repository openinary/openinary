// The Openinary MCP server: POST /mcp, for coding agents (Claude Code, Cursor,
// Codex...). Loaded on the first /mcp request only, like the auth instance, so
// none of it counts against the Worker's startup budget.
//
// Every media tool calls the same media-ops.ts the dashboard's /storage and
// /upload routes answer with, on the account the agent's token resolves to,
// so metering and cache purges are exactly the ones a dashboard session gets.
// The token is verified once per call, here.

import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { UPLOAD_SIGN_DEFAULT_EXPIRES_IN, UPLOAD_SIGN_MAX_EXPIRES_IN } from "@openinary/core/url";
import { DOCS_SITE_URL } from "@openinary/site";
import { AUTH_URL, dashboardUrl } from "../config.js";
import { cdnFilePath } from "../cdn/path.js";
import { activeBucketFor } from "../lib/account.js";
import { ownsBucket } from "../lib/bucket.js";
import { MCP_TOOLS, type McpToolName } from "../../shared/mcp-tools.js";
import { can } from "../../shared/permissions.js";
import { identityOfMcp } from "../lib/identity.js";
import {
  createFolder,
  deletePath,
  fileMetadata,
  isRefusal,
  listFiles,
  movePath,
  type Outcome,
  renamePath,
  signUpload,
  storageKey,
} from "../media-ops.js";
import { type Ctx, setTenant, tenantOf } from "../routes/tenant.js";
import { logCall, mayCall, pinnedBucketOf, policyOf } from "./policy.js";
import { verifyMcpRequest } from "./token.js";

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

const text = (value: unknown, isError = false): ToolResult => ({
  content: [
    {
      type: "text",
      text: typeof value === "string" ? value : JSON.stringify(value, null, 2),
    },
  ],
  ...(isError && { isError }),
});

/** An outcome as the agent reads it: the value, or the refusal's reason. */
const reply = (outcome: Outcome<unknown>): ToolResult =>
  isRefusal(outcome) ? text(outcome.refused.message, true) : text(outcome);

const pathArg = z
  .string()
  .min(1)
  .describe('Path inside the bucket, e.g. "products/shoe.jpg"');

export async function handleMcp(c: Ctx): Promise<Response> {
  const verified = await verifyMcpRequest(c.req.raw);
  if ("challenge" in verified) return verified.challenge;

  const { claims } = verified;
  const identity = await identityOfMcp(claims);
  const [policy, pinned] = await Promise.all([
    policyOf(identity.accountId),
    pinnedBucketOf(identity.accountId, claims.sub, claims.clientId),
  ]);
  // Settings > AI & MCP > Allow agents, off: the agent reads why.
  if (!policy.allowAgents) {
    return Response.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32001,
          message: `Agents are turned off for this workspace. An owner or admin can turn them back on in ${dashboardUrl.mcpSettings}.`,
        },
      },
      { status: 403 },
    );
  }
  // The bucket picked on the consent screen, while it still exists.
  const bucketId =
    pinned && (await ownsBucket(identity.accountId, pinned))
      ? pinned
      : await activeBucketFor(identity);
  setTenant(c, identity.accountId, bucketId, identity.customerData);
  const tenant = tenantOf(c);
  const deliveryBase = `${AUTH_URL}/b/${bucketId}`;

  /** What a call worked on, for the call log: a path, or "from → to". */
  const targetOf = (tool: string, args: Record<string, unknown>) => {
    const path =
      typeof args.path === "string"
        ? args.path
        : typeof args.folder === "string"
          ? args.folder
          : "";
    if (tool === "move")
      return `${path} → ${(args.destination as string) || "/"}`;
    if (tool === "rename") return `${path} → ${args.name}`;
    return path || (tool === "get_account" ? null : "/");
  };

  const factory = () => {
    const server = new McpServer(
      { name: "openinary", version: "1.0.0" },
      {
        // Connecting is not a request to change the project: some people
        // only want somewhere to put files.
        instructions: `Openinary is media storage and delivery: files in the user's bucket, served with on-the-fly transformations. Connecting this server is not a request to change the project. Unless the user already said what they want, ask them first: integrate Openinary into the project or one part of it, migrate from Cloudinary, or just store and manage files (list_files, create_upload_url, create_folder, move, rename, delete, get_file). Do only what they pick. For integrating or migrating, use the openinary skill if it is installed (npx skills add openinary/openinary --skill openinary), otherwise the docs at ${DOCS_SITE_URL}/llms.txt, with this account's values from get_account.`,
      },
    );

    // Every registerTool below goes through here: a tool switched off for the
    // workspace is not offered at all, and each call lands in the call log.
    const registerTool = server.registerTool.bind(server) as (
      ...args: unknown[]
    ) => unknown;
    type Handler = (args: Record<string, unknown>, extra: unknown) => Promise<ToolResult>;
    server.registerTool = ((name: McpToolName, config: unknown, handler: Handler) => {
      // A viewer's agent reads, like the viewer.
      const readOnly = !can(identity.role, "media.write") && MCP_TOOLS.find((t) => t.name === name)?.kind !== "read";
      if (!mayCall(policy, name) || readOnly) return undefined;
      const logged: Handler = async (args, extra) => {
        let ok = false;
        try {
          const result = await handler(args, extra);
          ok = !result.isError;
          return result;
        } finally {
          c.executionCtx.waitUntil(
            logCall({
              accountId: identity.accountId,
              userId: claims.sub,
              clientId: claims.clientId,
              tool: name,
              target: targetOf(name, args ?? {}),
              ok,
            }),
          );
        }
      };
      return registerTool(name, config, logged);
    }) as unknown as typeof server.registerTool;

    server.registerTool(
      "get_account",
      {
        title: "This account's Openinary values",
        description:
          "The API host, bucket id and public delivery base of the account this agent is connected to. Call it before writing any Openinary URL or config, and fill the placeholders of the Openinary skill's guides with it.",
        annotations: { readOnlyHint: true },
      },
      async () =>
        text({
          apiHost: AUTH_URL,
          bucketId,
          deliveryBase,
          deliveryUrl: `${deliveryBase}/t/{transformations}/{path}`,
          originalUrl: `${deliveryBase}/t/{path}`,
          apiKeys: dashboardUrl.apiKeys,
          note: "OPENINARY_API_KEY is created by the user in the dashboard and written into the backend environment by them. Never ask for it in chat.",
        }),
    );

    server.registerTool(
      "list_files",
      {
        title: "List files",
        description:
          "Files and folders at one level of the bucket. Omit path for the root.",
        inputSchema: z.object({
          path: z
            .string()
            .optional()
            .describe('Folder to list, e.g. "products"'),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ path }) => reply(await listFiles(tenant, path ?? "")),
    );

    server.registerTool(
      "get_file",
      {
        title: "Get a file and its URL",
        description:
          'A file\'s metadata and its public delivery URL. Pass transformations (e.g. "w_800,h_600,c_fill,f_webp") to get a transformed URL; the first request for a new transformation may answer 202 while it is generated.',
        inputSchema: z.object({
          path: pathArg,
          transformations: z
            .string()
            .optional()
            .describe("Transformation segment, without slashes"),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ path, transformations }) => {
        const filePath = storageKey(path);
        if (isRefusal(filePath)) return reply(filePath);
        const metadata = await fileMetadata(tenant, filePath);
        if (isRefusal(metadata)) return reply(metadata);
        const transform = (transformations ?? "").replace(/^\/+|\/+$/g, "");
        const url = `${AUTH_URL}${cdnFilePath(bucketId, filePath, transform)}`;
        return text({ url, metadata });
      },
    );

    server.registerTool(
      "create_upload_url",
      {
        title: "Get an upload signature",
        description:
          "A short-lived signature to upload files into one folder. Then POST multipart/form-data to the returned uploadUrl with fields `signature` and one or more `files` (e.g. curl -F signature=... -F files=@./photo.jpg). The response lists each stored path.",
        inputSchema: z.object({
          folder: z
            .string()
            .optional()
            .describe("Target folder; root when omitted"),
          expiresIn: z
            .number()
            .int()
            .min(1)
            .max(UPLOAD_SIGN_MAX_EXPIRES_IN)
            .optional()
            .describe(
              `Seconds the signature stays valid (default ${UPLOAD_SIGN_DEFAULT_EXPIRES_IN})`,
            ),
        }),
      },
      async ({ folder, expiresIn }) => {
        const signed = signUpload(tenant, folder, expiresIn);
        if (isRefusal(signed)) return reply(signed);
        return text({ uploadUrl: `${AUTH_URL}/upload`, ...signed });
      },
    );

    server.registerTool(
      "create_folder",
      {
        title: "Create a folder",
        description: "Creates an empty folder in the bucket.",
        inputSchema: z.object({ path: pathArg }),
      },
      async ({ path }) => reply(await createFolder(tenant, path)),
    );

    server.registerTool(
      "move",
      {
        title: "Move a file or folder",
        description:
          "Moves a file or a whole folder into another folder. Omit destination to move it to the root.",
        inputSchema: z.object({
          path: pathArg,
          destination: z.string().optional().describe("Target folder"),
        }),
      },
      async ({ path, destination }) =>
        reply(await movePath(tenant, path, destination ?? "")),
    );

    server.registerTool(
      "rename",
      {
        title: "Rename a file or folder",
        description: "Renames in place, in the same folder.",
        inputSchema: z.object({
          path: pathArg,
          name: z.string().min(1).describe("New name, without slashes"),
        }),
      },
      async ({ path, name }) => reply(await renamePath(tenant, path, name)),
    );

    server.registerTool(
      "delete",
      {
        title: "Delete a file or folder",
        description:
          "Permanently deletes a file, or a folder and everything in it, with all its cached transformations. This cannot be undone: confirm with the user first.",
        inputSchema: z.object({ path: pathArg }),
        annotations: { destructiveHint: true, idempotentHint: true },
      },
      async ({ path }) => reply(await deletePath(tenant, path)),
    );

    return server;
  };

  return createMcpHandler(factory).fetch(c.req.raw);
}
