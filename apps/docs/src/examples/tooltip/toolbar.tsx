import { Button } from "@openinary/design/button";
import { Kbd } from "@openinary/design/kbd";
import { Tooltip, TooltipProvider } from "@openinary/design/tooltip";
import { Copy, Download, Trash2 } from "lucide-react";

export default function TooltipToolbar() {
  return (
    <TooltipProvider>
      <div className="flex gap-1">
        <Tooltip content="Copy URL" shortcut={<Kbd keys={["mod", "C"]} />}>
          <Button variant="ghost" icon={<Copy />} aria-label="Copy URL" />
        </Tooltip>
        <Tooltip content="Download">
          <Button variant="ghost" icon={<Download />} aria-label="Download" />
        </Tooltip>
        <Tooltip content="Delete" shortcut={<Kbd keys="del" />}>
          <Button variant="ghost" icon={<Trash2 />} aria-label="Delete" />
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
