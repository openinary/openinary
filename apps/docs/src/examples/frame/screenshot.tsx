import { Frame } from "@openinary/design/frame";

export default function FrameScreenshot() {
  return (
    <Frame caption="Every bucket of the workspace, with its provider, its files and its storage." className="mx-auto max-w-[560px]">
      <img src="/docs/images/design/buckets-light.webp" width={1280} height={800} alt="The list of buckets in the settings" />
    </Frame>
  );
}
