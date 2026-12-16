import { Embed } from "@openinary/design/embed";
import { BookOpen } from "lucide-react";

export default function EmbedLinks() {
  return (
    <div className="grid w-full max-w-[480px] gap-2">
      <Embed href="/docs/quickstart" title="Quickstart" description="Upload a file and transform it in five minutes" media={<BookOpen />} />
      <Embed
        href="https://github.com/openinary/openinary"
        title="openinary/openinary"
        description="The source code, on GitHub"
        media={<img src="/docs/favicon.svg" alt="" className="p-2" />}
      />
    </div>
  );
}
