import { Quote } from "@openinary/design/quote";

export default function QuoteRule() {
  return (
    <Quote author="RFC 9110, HTTP Semantics" cite="https://www.rfc-editor.org/rfc/rfc9110#name-202-accepted" className="max-w-[56ch]">
      The request has been accepted for processing, but the processing has not been completed.
    </Quote>
  );
}
