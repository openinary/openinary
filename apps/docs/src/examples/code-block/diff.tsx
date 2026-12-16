import { CodeBlock } from "@openinary/design/code-block";

const code = `<img
  src="/uploads/hero-banner.jpg"
  src="https://cdn.openinary.dev/b/k3x9/t/w_800,f_auto/hero-banner.jpg"
  width="800"
  alt="The new collection on a wooden table"
/>`;

export default function CodeBlockDiff() {
  return <CodeBlock title="hero.html" code={code} lines={{ removed: [2], added: [3] }} />;
}
