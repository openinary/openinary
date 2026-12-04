"use client";

/**
 * Integrate. Cloud: connect a coding agent to the MCP server (one prompt, or
 * the command for each client), and the agents already connected. Self-hosted
 * has no MCP server: the prompt that sets the integration up, prefilled with
 * this instance's URLs.
 */
import { useOpeninary } from "@openinary/ui";
import { useState } from "react";
import { Skeleton } from "skullet/react";

import { useDocumentTitle } from "../../hooks/use-document-title";
import { type ConnectedAgent, useDashboard } from "../../adapter";
import { Btn, cx, I, Sec } from "../primitives";
import { AgentLine, DocsBtn, docs, PageHead } from "./common";

type AgentKey = "prompt" | "claude" | "cursor" | "codex" | "vscode" | "other";

const AGLOGO = {
  claude:
    "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z",
  cursor:
    "M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23",
  codex:
    "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z",
  copilot:
    "M23.922 16.997C23.061 18.492 18.063 22.02 12 22.02 5.937 22.02.939 18.492.078 16.997A.641.641 0 0 1 0 16.741v-2.869a.883.883 0 0 1 .053-.22c.372-.935 1.347-2.292 2.605-2.656.167-.429.414-1.055.644-1.517a10.098 10.098 0 0 1-.052-1.086c0-1.331.282-2.499 1.132-3.368.397-.406.89-.717 1.474-.952C7.255 2.937 9.248 1.98 11.978 1.98c2.731 0 4.767.957 6.166 2.093.584.235 1.077.546 1.474.952.85.869 1.132 2.037 1.132 3.368 0 .368-.014.733-.052 1.086.23.462.477 1.088.644 1.517 1.258.364 2.233 1.721 2.605 2.656a.841.841 0 0 1 .053.22v2.869a.641.641 0 0 1-.078.256Zm-11.75-5.992h-.344a4.359 4.359 0 0 1-.355.508c-.77.947-1.918 1.492-3.508 1.492-1.725 0-2.989-.359-3.782-1.259a2.137 2.137 0 0 1-.085-.104L4 11.746v6.585c1.435.779 4.514 2.179 8 2.179 3.486 0 6.565-1.4 8-2.179v-6.585l-.098-.104s-.033.045-.085.104c-.793.9-2.057 1.259-3.782 1.259-1.59 0-2.738-.545-3.508-1.492a4.359 4.359 0 0 1-.355-.508Zm2.328 3.25c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm-5 0c.549 0 1 .451 1 1v2c0 .549-.451 1-1 1-.549 0-1-.451-1-1v-2c0-.549.451-1 1-1Zm3.313-6.185c.136 1.057.403 1.913.878 2.497.442.544 1.134.938 2.344.938 1.573 0 2.292-.337 2.657-.751.384-.435.558-1.15.558-2.361 0-1.14-.243-1.847-.705-2.319-.477-.488-1.319-.862-2.824-1.025-1.487-.161-2.192.138-2.533.529-.269.307-.437.808-.438 1.578v.021c0 .265.021.562.063.893Zm-1.626 0c.042-.331.063-.628.063-.894v-.02c-.001-.77-.169-1.271-.438-1.578-.341-.391-1.046-.69-2.533-.529-1.505.163-2.347.537-2.824 1.025-.462.472-.705 1.179-.705 2.319 0 1.211.175 1.926.558 2.361.365.414 1.084.751 2.657.751 1.21 0 1.902-.394 2.344-.938.475-.584.742-1.44.878-2.497Z",
} as const;
type LogoKey = keyof typeof AGLOGO;
const LOGO_STYLE: Record<LogoKey, [string, string]> = {
  claude: ["#fbeee8", "#d97757"],
  cursor: ["#1b1b1a", "#fff"],
  codex: ["#fff", "#0d0d0d"],
  copilot: ["#fff", "#1b1b1a"],
};

export function AgLogo({ k, size = 24 }: { k: LogoKey | null; size?: number }) {
  if (!k)
    return (
      <span className="ficon" style={{ width: size, height: size }}>
        <I n="terminal" s="xs" />
      </span>
    );
  const [bg, fg] = LOGO_STYLE[k];
  const z = Math.round(size * 0.58);
  return (
    <span className="ficon" style={{ width: size, height: size, background: bg, borderColor: bg === "#1b1b1a" ? bg : undefined }}>
      <svg viewBox="0 0 24 24" width={z} height={z} fill={fg} aria-hidden>
        <path d={AGLOGO[k]} />
      </svg>
    </span>
  );
}

/** Which logo a connected MCP client gets, from the name it registered with. */
const logoOf = (name: string): LogoKey | null => {
  const n = name.toLowerCase();
  if (n.includes("claude")) return "claude";
  if (n.includes("cursor")) return "cursor";
  if (n.includes("codex") || n.includes("openai") || n.includes("chatgpt")) return "codex";
  if (n.includes("code") || n.includes("copilot")) return "copilot";
  return null;
};

export const FWLOGO = {
  next: (z = 20) => (
    <svg width={z} height={z} viewBox="0 0 180 180" style={{ flex: "none" }} aria-hidden>
      <circle cx="90" cy="90" r="90" fill="#000" />
      <path d="M149.5 157.5 69.1 54H54v72h12.1V69.4l73.8 95.3a90 90 0 0 0 9.6-7.2Z" fill="url(#pg-nxa)" />
      <rect x="115" y="54" width="12" height="72" fill="url(#pg-nxb)" />
      <defs>
        <linearGradient id="pg-nxa" x1="109" y1="116.5" x2="144.5" y2="160.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="pg-nxb" x1="121" y1="54" x2="120.8" y2="106.9" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  ),
  react: (z = 20) => (
    <svg width={z} height={z} viewBox="-11.5 -10.2 23 20.5" style={{ flex: "none" }} aria-hidden>
      <circle r="2.05" fill="#149eca" />
      <g stroke="#149eca" strokeWidth="1" fill="none">
        <ellipse rx="11" ry="4.2" />
        <ellipse rx="11" ry="4.2" transform="rotate(60)" />
        <ellipse rx="11" ry="4.2" transform="rotate(120)" />
      </g>
    </svg>
  ),
  http: (z = 20) => (
    <span className="ficon" style={{ width: z, height: z }}>
      <I n="terminal" s="xs" />
    </span>
  ),
};

const fmtDay = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};

export function IntegratePage() {
  useDocumentTitle("Integrate");
  const { agentSetupPrompt, useConnectedAgents, useAiPrompt, analytics } = useDashboard();
  const { apiBaseUrl } = useOpeninary();
  const cloud = !!(agentSetupPrompt && useConnectedAgents);
  const guides: [keyof typeof FWLOGO, string, string, "nextjs" | "react" | null][] = [
    ["next", "Next.js", docs("guides/integrate/nextjs"), "nextjs"],
    ["react", "React", docs("guides/integrate/react"), "react"],
    ["http", "HTTP API", docs(cloud ? "cloud/api" : "media-transformations/overview"), null],
  ];
  return (
    <div className="page">
      <PageHead icon="integrate" title="Integrate">
        <DocsBtn href={docs(cloud ? "cloud/agent-setup" : "agent-setup")} />
      </PageHead>
      {cloud ? (
        <CloudAgents prompt={agentSetupPrompt!} mcpUrl={`${apiBaseUrl}/mcp`} useConnectedAgents={useConnectedAgents!} />
      ) : (
        <SelfPrompt useAiPrompt={useAiPrompt} onCopied={() => analytics?.integrationPromptCopied("ai")} />
      )}
      <Sec title="Guides" />
      <div className="pg-guides">
        {guides.map(([k, label, href, id]) => (
          <a key={k} className="tray nohead pg-guide" href={href} target="_blank" rel="noreferrer" onClick={() => id && analytics?.integrationDocsOpened(id)}>
            <span className="tb">
              {FWLOGO[k]()}
              <b>{label}</b>
              <I n="ext" s="s" className="f" />
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}

function SelfPrompt({ useAiPrompt, onCopied }: { useAiPrompt: () => string | null; onCopied: () => void }) {
  const prompt = useAiPrompt();
  const { aiPromptSample } = useDashboard();
  return (
    <>
      <Sec title="Set up with your agent" />
      <AgentLine text={prompt} sample={aiPromptSample} pri onCopied={onCopied} />
      <p className="q pg-hint">
        The prompt carries this instance's URLs, never an API key. Create one in{" "}
        <span className="mono">Settings, API keys</span> and keep it in your backend's <span className="mono">.env</span>.
      </p>
    </>
  );
}

function CloudAgents({
  prompt,
  mcpUrl,
  useConnectedAgents,
}: {
  prompt: string;
  mcpUrl: string;
  useConnectedAgents: NonNullable<ReturnType<typeof useDashboard>["useConnectedAgents"]>;
}) {
  const { analytics, Link } = useDashboard();
  const [k, setK] = useState<AgentKey>("prompt");
  const { agents, disconnect } = useConnectedAgents();
  const C: Record<AgentKey, [string, string]> = {
    prompt: ["Prompt", prompt],
    claude: ["Claude Code", `claude mcp add --transport http --scope user openinary ${mcpUrl}`],
    cursor: ["Cursor", `{ "mcpServers": { "openinary": { "url": "${mcpUrl}" } } }`],
    codex: ["Codex", `codex mcp add openinary --url ${mcpUrl}`],
    vscode: ["VS Code", `code --add-mcp '{"name":"openinary","type":"http","url":"${mcpUrl}"}'`],
    other: ["Other MCP client", mcpUrl],
  };
  const LOGO: Record<Exclude<AgentKey, "prompt">, LogoKey | null> = { claude: "claude", cursor: "cursor", codex: "codex", vscode: "copilot", other: null };
  return (
    <>
      <Sec title="Connect an agent" />
      <div className="pg-agent">
        <AgentLine text={C[k][1]} mono={k !== "prompt"} pri onCopied={() => analytics?.integrationPromptCopied(k === "prompt" ? "agent" : "ai")} />
        <div className="pg-chips">
          <span className="q pg-or">Or set it up for</span>
          {(Object.keys(LOGO) as Exclude<AgentKey, "prompt">[]).map((kk) => (
            <button key={kk} type="button" className={cx("chip", k === kk && "on pg-chip-on")} aria-pressed={k === kk} onClick={() => setK(kk)}>
              <AgLogo k={LOGO[kk]} size={16} />
              {C[kk][0]}
            </button>
          ))}
          {k !== "prompt" && (
            <button type="button" className="chip" onClick={() => setK("prompt")}>
              Back to the prompt
            </button>
          )}
          <span className="q pg-then">
            Then sign in once from the agent. Manage access in{" "}
            <Link href="/settings/mcp" className="pg-acc">
              AI &amp; MCP
            </Link>
            .
          </span>
        </div>
      </div>
      <Sec title="Connected agents" meta={agents ? String(agents.length) : undefined} />
      <AgentsTable agents={agents} disconnect={disconnect} />
    </>
  );
}

function AgentsTable({ agents, disconnect }: { agents: ConnectedAgent[] | undefined; disconnect: (id: string) => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const loading = agents === undefined;
  return (
    <Skeleton loading={loading} id="pg-agents" label="Loading connected agents">
    <div className="tray pg-agents">
      <div className="th">
        <span>Agent</span>
        <span>Connected</span>
        <span />
      </div>
      <div className="tb">
        {!loading && agents.length === 0 ? (
          <div className="pg-empty">
            <I n="bot" />
            <span>No agent connected yet. Paste the prompt above into one, it signs in on its own.</span>
          </div>
        ) : (
          (agents ?? SAMPLE_AGENTS).map((a) => (
            <div key={a.clientId} className="tr">
              <span className="pg-cell">
                <AgLogo k={logoOf(a.name)} />
                <span className="trunc">{a.name}</span>
              </span>
              <span className="q">{fmtDay(a.connectedAt)}</span>
              <span className="r pg-cell">
                {failed === a.clientId && <span className="pg-bad">Failed</span>}
                <Btn
                  v="sm"
                  loading={busy === a.clientId}
                  onClick={async () => {
                    setBusy(a.clientId);
                    setFailed(null);
                    try {
                      await disconnect(a.clientId);
                    } catch {
                      setFailed(a.clientId);
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  Disconnect
                </Btn>
              </span>
            </div>
          ))
        )}
      </div>
    </div>
    </Skeleton>
  );
}

const SAMPLE_AGENTS: ConnectedAgent[] = [
  { clientId: "sample-1", name: "Claude Code", connectedAt: "2026-11-02T10:00:00Z" },
  { clientId: "sample-2", name: "Cursor", connectedAt: "2026-11-12T10:00:00Z" },
];
