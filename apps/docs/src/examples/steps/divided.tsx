import { Step, Steps } from "@openinary/design/steps";
import { Check } from "lucide-react";

export default function StepsDivided() {
  return (
    <Steps variant="divided" className="mx-auto max-w-[560px]">
      <Step title="Create an API key" icon={<Check />}>
        Settings, API keys. Copy it now: it is shown once.
      </Step>
      <Step title="Upload a file">Drop it on the bucket "Marketing assets", or send it with the API.</Step>
      <Step title="Add a transformation to its URL">Put <code>w_800,f_auto</code> after <code>/t/</code>.</Step>
    </Steps>
  );
}
