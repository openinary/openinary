import { Button } from "@openinary/design/button";
import { ButtonGroup } from "@openinary/design/button-group";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@openinary/design/menu";
import { ChevronDown, FolderPlus, Link } from "lucide-react";

export default function ButtonGroupSplit() {
  return (
    <ButtonGroup aria-label="Upload">
      <Button variant="primary">Upload files</Button>
      <Menu>
        <MenuTrigger render={<Button variant="primary" icon={<ChevronDown />} aria-label="Other ways to upload" />} />
        <MenuContent align="end">
          <MenuItem icon={<FolderPlus />}>Upload a folder</MenuItem>
          <MenuItem icon={<Link />}>Import from a URL</MenuItem>
        </MenuContent>
      </Menu>
    </ButtonGroup>
  );
}
