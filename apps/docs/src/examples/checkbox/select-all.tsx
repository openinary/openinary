import { Checkbox, CheckboxGroup } from "@openinary/design/checkbox";
import { useState } from "react";

const files = ["hero-banner.jpg", "product-tour.mp4", "team-offsite-2026.heic"];

export default function CheckboxSelectAll() {
  const [picked, setPicked] = useState(["hero-banner.jpg"]);
  return (
    <CheckboxGroup aria-label="Files" allValues={files} value={picked} onValueChange={setPicked} className="mx-auto max-w-80">
      <Checkbox parent label={picked.length ? `${picked.length} of ${files.length} selected` : "Select all"} />
      <hr className="border-oi-line" />
      {files.map((file) => (
        <Checkbox key={file} value={file} label={file} />
      ))}
    </CheckboxGroup>
  );
}
