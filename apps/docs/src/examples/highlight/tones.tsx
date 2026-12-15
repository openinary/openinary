import { Highlight } from "@openinary/design/highlight";

export default function HighlightTones() {
  return (
    <div className="grid max-w-[60ch] gap-3 text-oi-body text-oi-ink-soft">
      <p>
        Add <Highlight>w_800</Highlight> for the width, then <Highlight>f_auto</Highlight> for the format.
      </p>
      <p>
        The file went from <Highlight tone="danger">4.2 MB</Highlight> to <Highlight tone="success">310 KB</Highlight>, with{" "}
        <Highlight tone="warning">a slight loss</Highlight> in the shadows and <Highlight tone="neutral">the same size</Highlight> on the page.
      </p>
    </div>
  );
}
