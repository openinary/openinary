import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@openinary/design/context-menu";
import { Kbd } from "@openinary/design/kbd";
import { MenuItem, MenuSeparator } from "@openinary/design/menu";
import { Copy, Download, PenLine, Trash2 } from "lucide-react";

export default function ContextMenuFile() {
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={<button type="button" />}
        className="oi-focus w-56 overflow-hidden rounded-oi-lg border border-oi-line bg-oi-card"
      >
        <span className="block aspect-video bg-linear-to-br from-oi-data-4 to-oi-data-5" />
        <span className="block truncate px-3 pt-2 text-oi-label">hero-banner.jpg</span>
        <span className="block px-3 pb-2 text-oi-meta text-oi-ink-weak">1.8 MB</span>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <MenuItem icon={<Copy />} shortcut={<Kbd keys={["mod", "C"]} />}>
          Copy URL
        </MenuItem>
        <MenuItem icon={<Download />}>Download</MenuItem>
        <MenuItem icon={<PenLine />}>Rename</MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Trash2 />} danger>
          Delete
        </MenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
