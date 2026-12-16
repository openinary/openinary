import { Field } from "@openinary/design/field";
import { Select } from "@openinary/design/select";
import { useState } from "react";

const events = [
  { value: "uploaded", label: "File uploaded" },
  { value: "transformed", label: "File transformed" },
  { value: "deleted", label: "File deleted" },
  { value: "quota", label: "Usage limit reached" },
];

export default function SelectMultiple() {
  const [picked, setPicked] = useState(["uploaded", "deleted"]);
  return (
    <Field label="Send the webhook for" className="mx-auto max-w-80">
      <Select multiple items={events} value={picked} onValueChange={setPicked} placeholder="No event" />
    </Field>
  );
}
