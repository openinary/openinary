import { Alert } from "@openinary/design/alert";
import { Button } from "@openinary/design/button";
import { Spinner } from "@openinary/design/spinner";
import { useState } from "react";

export default function AlertProgress() {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const start = () => {
    setState("busy");
    setTimeout(() => setState("done"), 2500);
  };
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-3">
      <Button onClick={start} disabled={state === "busy"}>
        Clear the cache
      </Button>
      <div role="status" className="w-full">
        {state === "busy" && <Alert icon={<Spinner label={null} />}>Clearing 12,480 images from the cache.</Alert>}
        {state === "done" && <Alert tone="success">The cache is empty. Images are made again on the next visit.</Alert>}
      </div>
    </div>
  );
}
