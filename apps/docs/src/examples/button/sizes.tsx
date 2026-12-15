import { Button } from "@openinary/design/button";
import { ChevronDown, Ellipsis, Upload } from "lucide-react";

export default function ButtonSizes() {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-2">
        <Button icon={<Upload />}>Upload</Button>
        <Button iconEnd={<ChevronDown />}>Sort by date</Button>
        <Button icon={<Ellipsis />} aria-label="More actions" />
      </div>
      <div className="flex items-center gap-2">
        <Button size="small" icon={<Upload />}>
          Upload
        </Button>
        <Button size="small" iconEnd={<ChevronDown />}>
          Sort by date
        </Button>
        <Button size="small" icon={<Ellipsis />} aria-label="More actions" />
      </div>
    </div>
  );
}
