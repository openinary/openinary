import { CodeBlock } from "@openinary/design/code-block";
import { ConditionalContent } from "@openinary/design/conditional-content";
import { Cloud, Server } from "lucide-react";

export default function ConditionalContentEditions() {
  return (
    <div className="mx-auto grid max-w-[640px] gap-4">
      <ConditionalContent title="Cloud only" icon={<Cloud />}>
        <p>Files are served from the edge, close to the visitor. There is nothing to set up.</p>
      </ConditionalContent>
      <ConditionalContent title="Self-hosted only" icon={<Server />} note="From v0.10.0">
        <p>Put a CDN in front of your server, and let it cache every URL under this path:</p>
        <CodeBlock code="https://media.example.com/t/*" />
      </ConditionalContent>
    </div>
  );
}
