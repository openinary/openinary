import { Combobox } from "@openinary/design/combobox";
import { Field } from "@openinary/design/field";
import { useState } from "react";

const option = (tag: string) => ({ value: tag, label: tag });

export default function ComboboxCreate() {
  const [tags, setTags] = useState(() => ["homepage", "spring-2026", "product", "press"].map(option));
  const [picked, setPicked] = useState(["homepage"]);

  return (
    <Field label="Tags" description="Type a new one to create it." className="mx-auto max-w-80">
      <Combobox
        multiple
        items={tags}
        value={picked}
        onValueChange={setPicked}
        onCreate={(tag) => {
          setTags([...tags, option(tag)]);
          setPicked([...picked, tag]);
        }}
        placeholder="Add tags"
      />
    </Field>
  );
}
