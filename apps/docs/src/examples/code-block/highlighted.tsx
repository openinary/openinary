import { CodeBlock } from "@openinary/design/code-block";
// The output of Shiki on the server, and the source it was given.
import html from "./upload.html?raw";
import code from "./upload.txt?raw";

export default function CodeBlockHighlighted() {
  return <CodeBlock title="upload.ts" language="TypeScript" code={code} html={html} lineNumbers lines={{ marked: [6] }} />;
}
