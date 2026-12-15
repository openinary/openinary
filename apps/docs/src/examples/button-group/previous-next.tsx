import { Button } from "@openinary/design/button";
import { ButtonGroup } from "@openinary/design/button-group";
import { ChevronLeft, ChevronRight, Copy, Download, Trash2 } from "lucide-react";

export default function ButtonGroupPreviousNext() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <ButtonGroup aria-label="Browse files">
        <Button icon={<ChevronLeft className="oi-flip" />} aria-label="Previous file" />
        <Button icon={<ChevronRight className="oi-flip" />} aria-label="Next file" />
      </ButtonGroup>
      <ButtonGroup aria-label="3 selected files">
        <Button icon={<Copy />}>Copy URLs</Button>
        <Button icon={<Download />}>Download</Button>
        <Button icon={<Trash2 />} aria-label="Delete" />
      </ButtonGroup>
    </div>
  );
}
