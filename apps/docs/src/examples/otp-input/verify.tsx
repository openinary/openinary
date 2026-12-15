import { Button } from "@openinary/design/button";
import { Field } from "@openinary/design/field";
import { OTPInput } from "@openinary/design/otp-input";
import { useState } from "react";

export default function OTPInputVerify() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "checking" | "wrong" | "right">("idle");

  const verify = (value: string) => {
    setStatus("checking");
    // Stands for the request: only 123456 passes.
    setTimeout(() => setStatus(value === "123456" ? "right" : "wrong"), 900);
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6) verify(code);
      }}
    >
      <Field
        label="Sign-in code"
        description={status === "right" ? "The code is right." : "Try 123456, or anything else to see the error."}
        error={status === "wrong" && "This code is wrong or has expired."}
      >
        <OTPInput
          value={code}
          onValueChange={(value) => {
            setCode(value);
            setStatus("idle");
          }}
          onValueComplete={verify}
          readOnly={status === "checking"}
        />
      </Field>
      <Button type="submit" variant="primary" loading={status === "checking"} className="self-start">
        Verify
      </Button>
    </form>
  );
}
