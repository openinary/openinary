import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";

export default function InputStates() {
  return (
    <div className="mx-auto grid max-w-2xl gap-5 sm:grid-cols-3">
      <Field label="Folder" error="Use letters, digits and dashes.">
        <Input defaultValue="spring / summer" />
      </Field>
      <Field label="Workspace ID" description="Read-only: select it to copy.">
        <Input mono readOnly defaultValue="ws_7f3k2m9q" />
      </Field>
      <Field label="Region" disabled description="Set at creation.">
        <Input defaultValue="Europe" />
      </Field>
    </div>
  );
}
