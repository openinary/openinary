import { Button } from "@openinary/design/button";
import { Divider } from "@openinary/design/divider";
import { Copy, Download, Trash2 } from "lucide-react";

export default function DividerVertical() {
  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" icon={<Copy />} aria-label="Copy URL" />
      <Button variant="ghost" icon={<Download />} aria-label="Download" />
      <Divider orientation="vertical" />
      <Button variant="ghost" icon={<Trash2 />} aria-label="Delete" />
    </div>
  );
}
