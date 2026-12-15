import { Button } from "@openinary/design/button";
import { Menu, MenuContent, MenuItem, MenuSub, MenuSubTrigger, MenuTrigger } from "@openinary/design/menu";
import { ChevronDown, Download, FolderInput, Star } from "lucide-react";

export default function MenuSubmenu() {
  return (
    <Menu>
      <MenuTrigger render={<Button iconEnd={<ChevronDown />}>3 files selected</Button>} />
      <MenuContent>
        <MenuItem icon={<Download />}>Download</MenuItem>
        <MenuSub>
          <MenuSubTrigger icon={<FolderInput />}>Move to</MenuSubTrigger>
          <MenuContent minWidth={160}>
            <MenuItem>campaigns</MenuItem>
            <MenuItem>products</MenuItem>
            <MenuItem>Archive</MenuItem>
          </MenuContent>
        </MenuSub>
        <MenuItem icon={<Star />} disabled>
          Add to favorites
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
