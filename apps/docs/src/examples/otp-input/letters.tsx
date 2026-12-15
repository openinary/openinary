import { Field } from "@openinary/design/field";
import { OTPInput } from "@openinary/design/otp-input";

export default function OTPInputLetters() {
  return (
    <Field label="Recovery code" description="One of the codes you saved when you turned on two-step sign-in." className="mx-auto w-fit">
      <OTPInput length={8} groupAfter={4} validationType="alphanumeric" normalizeValue={(code) => code.toUpperCase()} defaultValue="K7QF" />
    </Field>
  );
}
