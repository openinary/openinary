import { Checkbox } from "@openinary/design/checkbox";

export default function CheckboxBare() {
  return (
    <div className="flex items-center gap-6">
      <Checkbox aria-label="Select hero-banner.jpg" />
      <Checkbox aria-label="Select product-tour.mp4" defaultChecked />
      <Checkbox aria-label="Select all files" indeterminate />
      <Checkbox aria-label="Select locked.psd" disabled />
      <Checkbox aria-label="Select archive.zip" disabled defaultChecked />
    </div>
  );
}
