import { Combobox } from "@openinary/design/combobox";
import { Field } from "@openinary/design/field";

const buckets = [
  { value: "marketing", label: "Marketing assets", end: "1,204" },
  { value: "products", label: "Product photos", end: "18,930" },
  { value: "avatars", label: "User avatars", end: "52,118" },
  { value: "blog", label: "Blog covers", end: "340" },
  { value: "press", label: "Press kit", end: "27" },
  { value: "tutorials", label: "Tutorial videos", end: "86" },
];

export default function ComboboxBasic() {
  return (
    <Field label="Bucket" className="mx-auto max-w-80">
      <Combobox items={buckets} defaultValue="marketing" placeholder="Search buckets" empty="No bucket with this name" />
    </Field>
  );
}
