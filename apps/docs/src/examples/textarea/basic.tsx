import { Field } from "@openinary/design/field";
import { Textarea } from "@openinary/design/textarea";

export default function TextareaBasic() {
  return (
    <Field label="Alternative text" optional description="Read aloud by screen readers in place of the picture." className="mx-auto max-w-96">
      <Textarea placeholder="A red kayak on a still lake" />
    </Field>
  );
}
