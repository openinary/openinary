import { Prompt } from "@openinary/design/prompt";

const TEXT = `Write the Openinary URL that crops hero-banner.jpg to a 1200 x 630 social card.
Keep the subject in the frame, serve it as WebP at quality 80, and explain each part of the URL.`;

export default function PromptOpenIn() {
  return <Prompt title="Make a social card URL" text={TEXT} openIn={["claude", "chatgpt", "cursor"]} />;
}
