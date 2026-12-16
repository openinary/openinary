import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";

export default function FieldBasic() {
  return (
    <div className="flex mx-auto max-w-96 flex-col gap-5">
      <Field label="Bucket name" description="Part of every URL. Lowercase letters, digits and dashes.">
        <Input defaultValue="marketing-assets" />
      </Field>
      <Field label="Description" optional>
        <Input placeholder="What the bucket is for" />
      </Field>
    </div>
  );
}
