import { Avatar } from "@openinary/design/avatar";
import { Quote } from "@openinary/design/quote";

export default function QuoteCard() {
  return (
    <Quote
      variant="card"
      author="Alex"
      role="workspace owner"
      avatar={<Avatar name="Alex" decorative />}
      className="max-w-[420px]"
    >
      <p>Keep the spring campaign online until the end of the month: partners still link to these images.</p>
      <p>After that, the whole folder can go.</p>
    </Quote>
  );
}
