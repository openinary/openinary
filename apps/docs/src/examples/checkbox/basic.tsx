import { Checkbox } from "@openinary/design/checkbox";

export default function CheckboxBasic() {
  return (
    <div className="flex max-w-sm flex-col gap-4">
      <Checkbox label="Keep the original file" description="Transformed versions are made from it on demand." defaultChecked />
      <Checkbox label="Remove location data" description="Strips GPS coordinates from photos when they are uploaded." />
      <Checkbox label="Scan for duplicates" description="Available once the bucket holds 100 files." disabled />
    </div>
  );
}
