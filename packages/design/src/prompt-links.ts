/** The tools a prompt can be sent to, and the address that opens each with the text typed in. */
const TOOLS = {
  claude: { name: "Claude", url: "https://claude.ai/new?q=" },
  chatgpt: { name: "ChatGPT", url: "https://chatgpt.com/?q=" },
  cursor: { name: "Cursor", url: "https://cursor.com/link/prompt?text=" },
};

export type PromptTool = keyof typeof TOOLS;

/** Cursor documents 8,000 characters as the longest link it takes. The others document nothing: same limit. */
const MAX_URL = 8000;

/** The links of a prompt, without the tools its length rules out. */
export function promptLinks(text: string, tools: PromptTool[]) {
  return tools.map((tool) => ({ tool, name: TOOLS[tool].name, href: TOOLS[tool].url + encodeURIComponent(text) })).filter((l) => l.href.length <= MAX_URL);
}
