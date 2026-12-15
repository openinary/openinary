import { Meter } from "@openinary/design/meter";

const formats = [
  { name: "WebP", share: 64 },
  { name: "AVIF", share: 27 },
  { name: "JPEG", share: 9 },
];

export default function MeterShare() {
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4">
      {formats.map((f) => (
        <Meter key={f.name} kind="share" label={f.name} value={f.share} />
      ))}
    </div>
  );
}
