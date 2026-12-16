import { Button } from "@openinary/design/button";
import { ArrowRight } from "lucide-react";

export default function ButtonLink() {
  return (
    <Button render={<a href="/docs/quickstart" />} nativeButton={false} iconEnd={<ArrowRight className="oi-flip" />}>
      Read the quickstart
    </Button>
  );
}
