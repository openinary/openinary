import { Button } from "@openinary/design/button";
import { Kbd } from "@openinary/design/kbd";

export default function ButtonShortcut() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button shortcut={<Kbd keys="U" />} aria-keyshortcuts="U">
        Upload
      </Button>
      <Button variant="primary" shortcut={<Kbd keys={["mod", "enter"]} />} aria-keyshortcuts="Meta+Enter Control+Enter">
        Create bucket
      </Button>
    </div>
  );
}
