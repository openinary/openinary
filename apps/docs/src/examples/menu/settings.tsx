import { Button } from "@openinary/design/button";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@openinary/design/menu";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

export default function MenuSettings() {
  const [sort, setSort] = useState("date");
  const [size, setSize] = useState(true);
  const [tags, setTags] = useState(false);
  return (
    <Menu>
      <MenuTrigger render={<Button iconEnd={<ChevronDown />}>View</Button>} />
      <MenuContent>
        <MenuRadioGroup value={sort} onValueChange={setSort}>
          <MenuGroup label="Sort by">
            <MenuRadioItem value="date">Date</MenuRadioItem>
            <MenuRadioItem value="name">Name</MenuRadioItem>
            <MenuRadioItem value="size">Size</MenuRadioItem>
          </MenuGroup>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuGroup label="Show">
          <MenuCheckboxItem checked={size} onCheckedChange={setSize}>
            File size
          </MenuCheckboxItem>
          <MenuCheckboxItem checked={tags} onCheckedChange={setTags}>
            Tags
          </MenuCheckboxItem>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
