import { Kbd } from "@openinary/design/kbd";

export default function KbdKeys() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Kbd keys="U" />
      <Kbd keys={["mod", "K"]} />
      <Kbd keys={["mod", "shift", "C"]} />
      <Kbd keys={["alt", "up"]} />
      <Kbd keys="enter" />
      <Kbd keys="esc" />
    </div>
  );
}
