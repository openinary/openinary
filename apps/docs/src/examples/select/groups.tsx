import { Field } from "@openinary/design/field";
import { Select } from "@openinary/design/select";
import { Film, FolderClosed, Image } from "lucide-react";

const buckets = [
  {
    label: "Images",
    items: [
      { value: "marketing", label: "Marketing assets", icon: <Image />, end: "1,204" },
      { value: "products", label: "Product photos", icon: <Image />, end: "18,930" },
    ],
  },
  {
    label: "Videos",
    items: [
      { value: "tutorials", label: "Tutorials", icon: <Film />, end: "86" },
      { value: "events", label: "Events", icon: <Film />, end: "12" },
    ],
  },
  { label: "Archived", items: [{ value: "2024", label: "Website 2024", icon: <FolderClosed />, disabled: true }] },
];

export default function SelectGroups() {
  return (
    <Field label="Move to" className="mx-auto max-w-80">
      <Select items={buckets} placeholder="Choose a bucket" />
    </Field>
  );
}
