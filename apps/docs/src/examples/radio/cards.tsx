import { Field } from "@openinary/design/field";
import { Radio, RadioGroup } from "@openinary/design/radio";

export default function RadioCards() {
  return (
    <Field label="Storage">
      <RadioGroup variant="card" defaultValue="openinary">
        <Radio value="openinary" label="Openinary storage" description="Nothing to set up. Files are served from the nearest edge." />
        <Radio value="s3" label="Your S3 bucket" description="Files stay in your account. You need an access key." />
        <Radio value="gcs" label="Google Cloud Storage" description="Ask an admin to turn it on for this workspace." disabled />
      </RadioGroup>
    </Field>
  );
}
