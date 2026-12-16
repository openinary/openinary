import { Button } from "@openinary/design/button";
import { Input } from "@openinary/design/input";
import { Kbd } from "@openinary/design/kbd";
import { Search } from "lucide-react";

export default function KbdInControls() {
  return (
    <div className="flex w-full max-w-md items-center gap-2">
      <Input aria-label="Search files" placeholder="Search files" start={<Search />} end={<Kbd keys="/" />} />
      <Button shortcut={<Kbd keys="U" />} aria-keyshortcuts="U">
        Upload
      </Button>
    </div>
  );
}
