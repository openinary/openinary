import { Switch } from "@openinary/design/switch";
import { useState } from "react";

// Stands for the request. It fails here, to show the way back.
const save = (_on: boolean) => new Promise<boolean>((done) => setTimeout(() => done(false), 900));

export default function SwitchSave() {
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);

  const flip = async (next: boolean) => {
    setOn(next);
    setFailed(false);
    if (await save(next)) return;
    setOn(!next);
    setFailed(true);
  };

  return (
    <div className="mx-auto max-w-96">
      <Switch label="Public bucket" description="Anyone with a URL can open its files." checked={on} onCheckedChange={flip} />
      <p role="status" className="mt-2 min-h-5 text-oi-meta text-oi-danger-ink">
        {failed && "Not saved: the server did not answer. Try again."}
      </p>
    </div>
  );
}
