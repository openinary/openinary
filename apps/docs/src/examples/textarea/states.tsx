import { Field } from "@openinary/design/field";
import { Textarea } from "@openinary/design/textarea";

export default function TextareaStates() {
  return (
    <div className="mx-auto grid max-w-2xl gap-5 sm:grid-cols-2">
      <Field label="Allowed domains" error="“localhost” needs a port, such as localhost:3000.">
        <Textarea rows={2} defaultValue={"shop.example.com\nlocalhost"} />
      </Field>
      <Field label="Bucket description" disabled description="Only an admin can change it.">
        <Textarea rows={2} defaultValue="Photos and videos for the spring campaign" />
      </Field>
    </div>
  );
}
