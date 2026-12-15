import { AlertDialog, AlertDialogContent } from "@openinary/design/alert-dialog";
import { Button } from "@openinary/design/button";
import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";
import { useState } from "react";

export default function AlertDialogControlled() {
  const [name, setName] = useState("Marketing assets");
  const [asking, setAsking] = useState(false);
  const dirty = name !== "Marketing assets";

  return (
    <div className="flex w-full max-w-72 flex-col gap-3">
      <Field label="Bucket name">
        <Input value={name} onValueChange={setName} />
      </Field>
      <Button className="self-start" disabled={!dirty} onClick={() => setAsking(true)}>
        Reset
      </Button>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent
          variant="primary"
          title="Reset the name?"
          description="What you typed is lost. The bucket keeps its current name."
          action="Reset"
          cancel="Keep editing"
          onAction={() => setName("Marketing assets")}
        />
      </AlertDialog>
    </div>
  );
}
