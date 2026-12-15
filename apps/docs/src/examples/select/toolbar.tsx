import { Select } from "@openinary/design/select";
import { ArrowUpDown } from "lucide-react";

const sorts = [
  { value: "newest", label: "Newest first" },
  { value: "name", label: "Name" },
  { value: "size", label: "Largest first" },
];
const sizes = [25, 50, 100].map((n) => ({ value: n, label: `${n} rows` }));

export default function SelectToolbar() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select aria-label="Sort by" items={sorts} defaultValue="newest" start={<ArrowUpDown />} className="w-40" />
      <Select aria-label="Rows per page" items={sizes} defaultValue={50} size="small" className="w-24" />
    </div>
  );
}
