import { Button } from "@openinary/design/button";
import { Input } from "@openinary/design/input";

export default function FocusRing() {
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-4">
      <p className="text-oi-meta text-oi-ink-weak">Click here, then press Tab.</p>
      <div className="flex w-full items-center gap-2">
        <Input aria-label="Search files" placeholder="Search files" />
        <Button>Filter</Button>
        <Button variant="primary">Upload</Button>
      </div>
    </div>
  );
}
