import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";
import { useState } from "react";

const taken = ["marketing-assets", "product-photos"];

export default function FieldError() {
  const [name, setName] = useState("marketing-assets");
  return (
    <Field
      label="Bucket name"
      description="Part of every URL."
      error={taken.includes(name) && "A bucket already has this name. Try marketing-assets-2."}
      className="mx-auto max-w-96"
    >
      <Input value={name} onValueChange={setName} />
    </Field>
  );
}
