import { Accordion, AccordionItem } from "@openinary/design/accordion";

export default function AccordionCard() {
  return (
    <Accordion className="mx-auto max-w-lg" defaultValue={["formats"]}>
      <AccordionItem value="formats" title="Which formats can I deliver?">
        WebP, AVIF, JPEG and PNG for images, MP4 and WebM for videos. With f_auto, each browser gets the best one it can
        read.
      </AccordionItem>
      <AccordionItem value="originals" title="Are my originals changed?">
        Never. A transformation writes a new file to the cache and leaves the one you uploaded alone.
      </AccordionItem>
      <AccordionItem value="domain" title="Can I use my own domain?">
        Yes. Add it in the settings of the workspace, then create the DNS record it shows you.
      </AccordionItem>
    </Accordion>
  );
}
