import { Button } from "@openinary/design/button";

export default function ButtonVariants() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button variant="primary">Upload files</Button>
      <Button>Preview</Button>
      <Button variant="soft">Upgrade</Button>
      <Button variant="ghost">Cancel</Button>
      <Button variant="danger-secondary">Delete bucket</Button>
      <Button variant="danger-ghost">Remove</Button>
      <Button variant="danger">Delete</Button>
    </div>
  );
}
