import { Field } from "@openinary/design/field";
import { OTPInput } from "@openinary/design/otp-input";

export default function OTPInputBasic() {
  return (
    <Field label="Sign-in code" description="Six digits, sent to your email address.">
      <OTPInput name="code" groupAfter={3} />
    </Field>
  );
}
