import { Input } from "@openinary/design/input";
import { Search } from "lucide-react";

export default function InputSizes() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Input aria-label="Filter buckets" placeholder="Filter buckets" start={<Search />} className="w-48" />
      <Input size="small" aria-label="Filter keys" placeholder="Filter keys" start={<Search />} className="w-48" />
    </div>
  );
}
