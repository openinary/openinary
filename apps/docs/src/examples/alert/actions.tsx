import { Alert } from "@openinary/design/alert";
import { Button } from "@openinary/design/button";
import { useState } from "react";

export default function AlertActions() {
  const [shown, setShown] = useState(true);
  if (!shown)
    return (
      <div className="text-center">
        <Button onClick={() => setShown(true)}>Show the alert again</Button>
      </div>
    );
  return (
    <Alert
      tone="warning"
      title="3 files were not uploaded"
      actions={<Button size="small">Try again</Button>}
      onDismiss={() => setShown(false)}
      className="mx-auto max-w-xl"
    >
      They are larger than the 50 MB limit of this workspace.
    </Alert>
  );
}
