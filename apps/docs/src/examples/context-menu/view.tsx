import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@openinary/design/context-menu";
import {
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubTrigger,
} from "@openinary/design/menu";
import { ArrowUpDown, FolderPlus, Upload } from "lucide-react";
import { useState } from "react";

export default function ContextMenuView() {
  const [names, setNames] = useState(true);
  const [sort, setSort] = useState("date");
  return (
    <ContextMenu>
      <ContextMenuTrigger className="grid h-40 w-full max-w-md place-items-center rounded-oi-lg border border-dashed border-oi-line-strong text-oi-meta text-oi-ink-weak">
        Right click in the empty space of the folder
      </ContextMenuTrigger>
      <ContextMenuContent>
        <MenuItem icon={<Upload />}>Upload files</MenuItem>
        <MenuItem icon={<FolderPlus />}>New folder</MenuItem>
        <MenuSeparator />
        <MenuSub>
          <MenuSubTrigger icon={<ArrowUpDown />}>Sort by</MenuSubTrigger>
          <MenuContent minWidth={160}>
            <MenuRadioGroup value={sort} onValueChange={setSort}>
              <MenuRadioItem value="date">Date</MenuRadioItem>
              <MenuRadioItem value="name">Name</MenuRadioItem>
              <MenuRadioItem value="size">Size</MenuRadioItem>
            </MenuRadioGroup>
          </MenuContent>
        </MenuSub>
        <MenuCheckboxItem checked={names} onCheckedChange={setNames}>
          Show file names
        </MenuCheckboxItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
