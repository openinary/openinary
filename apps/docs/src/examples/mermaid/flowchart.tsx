import { Mermaid } from "@openinary/design/mermaid";
import svg from "./delivery.svg?raw";

export default function MermaidFlowchart() {
  return (
    <Mermaid
      title="How an image is delivered"
      label="The browser asks for an image. If it is in the cache, the CDN answers. If not, Openinary reads the original from the bucket, resizes and encodes it, and the CDN keeps the result."
      svg={svg}
    />
  );
}
