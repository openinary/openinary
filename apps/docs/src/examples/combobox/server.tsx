import { Combobox, type Option } from "@openinary/design/combobox";
import { Field } from "@openinary/design/field";
import { useRef, useState } from "react";

const all = ["hero-banner.jpg", "hero-mobile.jpg", "checkout-icons.svg", "product-tour.mp4", "press-kit.zip"].map((name) => ({ value: name, label: name }));
// Stands for the request.
const search = (text: string) =>
  new Promise<Option[]>((done) => setTimeout(() => done(all.filter((f) => f.label.includes(text.toLowerCase()))), 600));

export default function ComboboxServer() {
  const [files, setFiles] = useState<Option[]>([]);
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef(0);

  const find = async (text: string) => {
    const turn = ++last.current;
    setBusy(true);
    const found = await search(text);
    if (turn !== last.current) return; // A newer search is running.
    setFiles(found);
    setBusy(false);
  };

  return (
    <Field label="Replace with" className="mx-auto max-w-80">
      <Combobox
        items={files}
        filter={null}
        value={value}
        onValueChange={setValue}
        onInputValueChange={(text, { reason }) => reason === "input-change" && find(text)}
        placeholder="Search files"
        empty={busy ? "Searching" : "Type a part of the name"}
      />
    </Field>
  );
}
