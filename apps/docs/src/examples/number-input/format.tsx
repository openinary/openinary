import { Field } from "@openinary/design/field";
import { NumberInput } from "@openinary/design/number-input";

export default function NumberInputFormat() {
  return (
    <div className="mx-auto grid max-w-md gap-5 sm:grid-cols-2">
      <Field label="Spend limit">
        <NumberInput defaultValue={50} min={5} step={5} format={{ style: "currency", currency: "USD", maximumFractionDigits: 0 }} />
      </Field>
      <Field label="Watermark opacity">
        <NumberInput defaultValue={0.6} min={0} max={1} step={0.05} format={{ style: "percent" }} />
      </Field>
    </div>
  );
}
