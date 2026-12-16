import { Button } from "@openinary/design/button";
import { Field } from "@openinary/design/field";
import { Input } from "@openinary/design/input";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export default function InputSecret() {
  const [shown, setShown] = useState(false);
  return (
    <Field label="Secret access key" description="Stored encrypted. You can replace it, never read it again." className="mx-auto max-w-96">
      <Input
        mono
        type={shown ? "text" : "password"}
        defaultValue="example-secret-key-for-docs"
        autoComplete="off"
        spellCheck={false}
        end={
          <Button
            variant="ghost"
            icon={shown ? <EyeOff /> : <Eye />}
            aria-label={shown ? "Hide the key" : "Show the key"}
            onClick={() => setShown(!shown)}
          />
        }
      />
    </Field>
  );
}
