import { Mermaid } from "@openinary/design/mermaid";
import svg from "./upload.svg?raw";

export default function MermaidSequence() {
  return (
    <Mermaid
      label="The browser sends a file to Openinary, which puts it in the bucket, then answers with the URL of the file."
      svg={svg}
      className="mx-auto max-w-[560px]"
    />
  );
}
