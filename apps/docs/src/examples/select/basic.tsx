import { Field } from "@openinary/design/field";
import { Select } from "@openinary/design/select";

const formats = [
  { value: "auto", label: "Automatic", description: "The lightest one the browser reads" },
  { value: "avif", label: "AVIF" },
  { value: "webp", label: "WebP" },
  { value: "jpeg", label: "JPEG" },
  { value: "png", label: "PNG" },
];

export default function SelectBasic() {
  return (
    <Field label="Output format" description="Used when the URL does not name one." className="mx-auto max-w-80">
      <Select items={formats} defaultValue="auto" />
    </Field>
  );
}
