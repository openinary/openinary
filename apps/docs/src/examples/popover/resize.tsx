import { Button } from "@openinary/design/button";
import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@openinary/design/popover";
import { Scaling } from "lucide-react";

export default function PopoverResize() {
  return (
    <Popover>
      <PopoverTrigger render={<Button icon={<Scaling />}>Resize</Button>} />
      <PopoverContent title="Resize" description="Leave one side empty to keep the proportions.">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Width">
            <Input inputMode="numeric" defaultValue="800" end="px" />
          </Field>
          <Field label="Height">
            <Input inputMode="numeric" placeholder="Auto" end="px" />
          </Field>
        </div>
        <PopoverClose render={<Button variant="primary">Apply</Button>} />
      </PopoverContent>
    </Popover>
  );
}
