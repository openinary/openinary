import { Kbd } from "@openinary/design/kbd";

export default function KbdInText() {
  return (
    <p className="max-w-sm text-center text-oi-body text-oi-ink-soft">
      Press <Kbd keys={["mod", "K"]} /> anywhere to find a file, then <Kbd keys="enter" /> to open it.
    </p>
  );
}
