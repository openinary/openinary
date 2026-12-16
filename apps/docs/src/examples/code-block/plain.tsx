import { CodeBlock } from "@openinary/design/code-block";

export default function CodeBlockPlain() {
  return (
    <div className="grid gap-4">
      <CodeBlock code="npx create-openinary -y" />
      <CodeBlock language="Response" wrap="toggle" code={'{ "success": true, "files": [{ "path": "campaigns/hero-banner.jpg", "size": 482113, "url": "https://cdn.openinary.dev/b/k3x9/t/campaigns/hero-banner.jpg" }] }'} />
    </div>
  );
}
