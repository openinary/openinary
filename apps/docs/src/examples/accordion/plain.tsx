import { Accordion, AccordionItem } from "@openinary/design/accordion";
import { Badge } from "@openinary/design/badge";
import { Crop, Droplets, Film } from "lucide-react";

export default function AccordionPlain() {
  return (
    <Accordion variant="plain" multiple className="mx-auto max-w-sm" defaultValue={["size"]}>
      <AccordionItem value="size" icon={<Crop />} title="Size and crop" meta="800 x 450">
        Scaled to cover the frame, then cropped from the center.
      </AccordionItem>
      <AccordionItem value="quality" icon={<Droplets />} title="Quality" meta="Auto">
        The lowest quality at which the eye sees no difference.
      </AccordionItem>
      <AccordionItem value="video" icon={<Film />} title="Video" meta={<Badge size="small">Images only</Badge>} disabled>
        Trim, frame rate and poster.
      </AccordionItem>
    </Accordion>
  );
}
