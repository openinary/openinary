import { Image } from "@openinary/design/image";

export default function ImageCaption() {
  return (
    <Image
      src="/docs/images/design/vase.webp"
      width={1200}
      height={960}
      alt="A white ceramic vase on a pale gray background"
      caption="The original, before w_600 is added to its URL."
      className="mx-auto max-w-[400px]"
    />
  );
}
