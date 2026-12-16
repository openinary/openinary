import { Image } from "@openinary/design/image";

export default function ImageZoom() {
  return (
    <Image
      frame
      zoom
      src="/docs/images/design/buckets-light.webp"
      srcDark="/docs/images/design/buckets-dark.webp"
      width={1280}
      height={800}
      alt="The list of buckets in the settings"
      caption="Settings, Buckets. Each one shows its storage and its files."
      className="mx-auto max-w-[480px]"
    />
  );
}
