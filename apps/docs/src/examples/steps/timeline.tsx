import { CodeBlock } from "@openinary/design/code-block";
import { Step, Steps } from "@openinary/design/steps";

export default function StepsTimeline() {
  return (
    <Steps className="mx-auto max-w-[560px]">
      <Step title="Create the project">
        <p>The command writes a <code>docker-compose.yml</code> and a <code>.env</code> with its secrets.</p>
        <CodeBlock code="npx create-openinary" />
      </Step>
      <Step title="Start the containers">
        <CodeBlock code="docker compose up -d" />
      </Step>
      <Step title="Open the dashboard">
        <p>It answers on port 3000. The first person to sign up is the admin.</p>
      </Step>
    </Steps>
  );
}
