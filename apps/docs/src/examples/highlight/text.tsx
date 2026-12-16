import { Highlight } from "@openinary/design/highlight";

export default function HighlightText() {
  return (
    <p className="max-w-[60ch] text-oi-body text-oi-ink-soft">
      Deleting a bucket also deletes <Highlight text tone="danger">its 1,284 files</Highlight>. The URLs stop answering{" "}
      <Highlight text tone="warning">within a minute</Highlight>.
    </p>
  );
}
