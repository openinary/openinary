import { VideoEmbed } from "@openinary/design/video";

export default function VideoEmbedExample() {
  return (
    <VideoEmbed
      // The address of the player of your host: https://player.vimeo.com/video/...
      src="/docs/images/design/clip.mp4"
      title="Openinary in one minute"
      poster="/docs/images/design/clip.jpg"
      caption="Plays on the site of the host, once you press play."
      className="mx-auto max-w-[480px]"
    />
  );
}
