import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";

export default function InputAffixes() {
  return (
    <div className="flex mx-auto max-w-96 flex-col gap-5">
      <Field label="Custom domain">
        <Input start="https://" placeholder="media.example.com" inputMode="url" autoCapitalize="none" />
      </Field>
      <Field label="Cache duration">
        <Input end="hours" defaultValue="24" inputMode="numeric" />
      </Field>
    </div>
  );
}
