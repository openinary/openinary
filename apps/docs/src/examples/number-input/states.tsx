import { Field } from "@openinary/design/field";
import { NumberInput } from "@openinary/design/number-input";

export default function NumberInputStates() {
  return (
    <div className="mx-auto grid max-w-2xl gap-5 sm:grid-cols-3">
      <Field label="Quality" description="At its maximum.">
        <NumberInput defaultValue={100} min={1} max={100} />
      </Field>
      <Field label="Duration" error="The clip lasts 12 seconds.">
        <NumberInput defaultValue={30} end="s" />
      </Field>
      <Field label="Seats" disabled description="Included in your plan.">
        <NumberInput defaultValue={3} />
      </Field>
    </div>
  );
}
