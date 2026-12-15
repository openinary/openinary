import { Prompt } from "@openinary/design/prompt";

const TEXT = `Serve the images of this project with Openinary.

1. Read https://openinary.dev/docs/llms.txt first.
2. Find every <img> that loads a JPEG or a PNG, and list them before you change anything.
3. Replace each URL with its Openinary one, at the width the image is shown at, in WebP.
4. Keep the alt text, the width and the height of each tag.
5. Run the build, then tell me which images you left out and why.

Do not change how images are uploaded.`;

export default function PromptBasic() {
  return <Prompt title="Serve a project's images with Openinary" text={TEXT} />;
}
