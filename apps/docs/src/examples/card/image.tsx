import { Card } from "@openinary/design/card";

const cover = (from: string, to: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><linearGradient id="g" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient><path fill="url(#g)" d="M0 0h16v9H0z"/><circle cx="11.5" cy="3" r="1.2" fill="#fff" opacity=".8"/><path d="M0 9l5-5 4 4 2-2 5 3z" fill="#fff" opacity=".35"/></svg>`)}`;

export default function CardImage() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Card
        link={<a href="#spring" />}
        image={<img src={cover("#f59e0b", "#db2777")} alt="" />}
        title="Spring campaign"
        description="48 images, shared with the design team"
      />
      <Card
        link={<a href="#blog" />}
        image={<img src={cover("#38bdf8", "#4f46e5")} alt="" />}
        title="Blog covers"
        description="126 images and 3 videos, resized to 1600 x 900 on delivery"
      />
    </div>
  );
}
