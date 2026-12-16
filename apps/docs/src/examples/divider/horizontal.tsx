import { Button } from "@openinary/design/button";
import { Divider } from "@openinary/design/divider";

export default function DividerHorizontal() {
  return (
    <div className="mx-auto flex max-w-xs flex-col gap-4">
      <Button className="w-full">Continue with GitHub</Button>
      <Divider label="or" />
      <Button className="w-full">Continue with email</Button>
      <Divider />
      <p className="text-center text-oi-meta text-oi-ink-weak">No account yet? Ask the owner of the workspace.</p>
    </div>
  );
}
