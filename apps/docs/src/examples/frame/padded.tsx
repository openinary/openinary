import { Badge } from "@openinary/design/badge";
import { Frame } from "@openinary/design/frame";

export default function FramePadded() {
  return (
    <Frame padded caption="The three states of a file after an upload." className="mx-auto max-w-[440px]">
      <div className="flex flex-wrap justify-center gap-2 py-4">
        <Badge tone="neutral">Waiting</Badge>
        <Badge tone="info">Processing</Badge>
        <Badge tone="success">Ready</Badge>
      </div>
    </Frame>
  );
}
