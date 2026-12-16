import { Field } from "@openinary/design/field";
import { Slider } from "@openinary/design/slider";

export default function SliderBasic() {
  return (
    <Field label="Quality" description="Lower is lighter. 80 suits most photos." className="mx-auto max-w-96">
      <Slider defaultValue={80} min={1} />
    </Field>
  );
}
