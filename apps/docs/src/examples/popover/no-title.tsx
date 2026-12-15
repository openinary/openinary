import { Button } from "@openinary/design/button";
import { Input } from "@openinary/design/input";
import { Popover, PopoverContent, PopoverTrigger } from "@openinary/design/popover";
import { Link2 } from "lucide-react";

export default function PopoverNoTitle() {
  return (
    <Popover>
      <PopoverTrigger render={<Button icon={<Link2 />}>Share</Button>} />
      <PopoverContent aria-label="Share hero-banner.jpg" align="center" className="w-80">
        <Input mono readOnly aria-label="URL of the file" defaultValue="https://cdn.openinary.dev/b/8f2c/t/w_800,f_webp/hero-banner.jpg" />
        <p className="m-0 text-oi-meta text-oi-ink-weak">Anyone with this URL can see the file.</p>
      </PopoverContent>
    </Popover>
  );
}
