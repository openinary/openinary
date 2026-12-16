import { Field } from "@openinary/design/field";
import { Textarea } from "@openinary/design/textarea";

const policy = `{
  "origins": ["https://shop.example.com"],
  "methods": ["GET", "HEAD"],
  "maxAge": 3600
}`;

export default function TextareaMono() {
  return (
    <Field label="CORS policy" description="Add a few lines: the box follows, up to ten of them." className="mx-auto max-w-96">
      <Textarea mono rows={4} maxRows={10} defaultValue={policy} spellCheck={false} />
    </Field>
  );
}
