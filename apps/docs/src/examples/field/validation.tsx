import { Button } from "@openinary/design/button";
import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";

export default function FieldValidation() {
  return (
    <form className="flex mx-auto max-w-96 flex-col gap-4" onSubmit={(e) => e.preventDefault()}>
      <Field
        name="origin"
        label="Allowed origin"
        description="The site that loads your files."
        validationMode="onBlur"
        validate={(value) => (String(value).startsWith("https://") ? null : "Start with https://, such as https://shop.example.com.")}
      >
        <Input defaultValue="shop.example.com" />
      </Field>
      <Button type="submit" variant="primary" className="self-start">
        Add origin
      </Button>
    </form>
  );
}
