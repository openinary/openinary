import { Button } from "@openinary/design/button";
import { Kbd } from "@openinary/design/kbd";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@openinary/design/menu";
import { Copy, Download, Ellipsis, PenLine, Trash2 } from "lucide-react";

export default function MenuActions() {
  return (
    <Menu>
      <MenuTrigger render={<Button icon={<Ellipsis />} aria-label="Actions on hero-banner.jpg" />} />
      <MenuContent>
        <MenuItem icon={<Copy />} shortcut={<Kbd keys={["mod", "C"]} />}>
          Copy URL
        </MenuItem>
        <MenuItem icon={<PenLine />}>Rename</MenuItem>
        <MenuItem icon={<Download />} render={<a href="/docs/images/Railway-Template---Light.png" download />}>
          Download
        </MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Trash2 />} danger>
          Delete
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
