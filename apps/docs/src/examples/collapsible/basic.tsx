import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@openinary/design/collapsible";
import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";

export default function CollapsibleBasic() {
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-3">
      <Field label="Bucket name">
        <Input defaultValue="Marketing assets" />
      </Field>
      <Collapsible>
        <CollapsibleTrigger>Advanced settings</CollapsibleTrigger>
        <CollapsibleContent>
          <Field label="Storage limit" description="Uploads are refused once it is reached.">
            <Input type="number" defaultValue={100} end="GB" />
          </Field>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
