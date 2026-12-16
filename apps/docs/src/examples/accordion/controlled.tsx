import { Accordion, AccordionItem } from "@openinary/design/accordion";
import { Button } from "@openinary/design/button";
import { useState } from "react";

const steps = [
  { value: "upload", title: "Upload a file", text: "Drop it in a bucket, or send it with the API." },
  { value: "transform", title: "Write the transformation", text: "Add w_800,f_webp to the address of the file." },
  { value: "deliver", title: "Use the URL", text: "The first visit makes the image, the next ones read the cache." },
];

export default function AccordionControlled() {
  const [open, setOpen] = useState<string[]>([]);
  const all = open.length === steps.length;
  return (
    <div className="mx-auto flex max-w-lg flex-col gap-3">
      <Button size="small" className="self-end" onClick={() => setOpen(all ? [] : steps.map((s) => s.value))}>
        {all ? "Close all" : "Open all"}
      </Button>
      <Accordion multiple value={open} onValueChange={setOpen}>
        {steps.map((s) => (
          <AccordionItem key={s.value} value={s.value} title={s.title}>
            {s.text}
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
