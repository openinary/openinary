import { Meter } from "@openinary/design/meter";

export default function MeterLevels() {
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-5">
      <Meter label="Marketing assets" value={48.2} max={100} valueText="48.2 GB of 100 GB" />
      <Meter label="Product photos" value={46.5} max={50} valueText="46.5 GB of 50 GB" />
      <Meter label="Archive" value={11.8} max={10} valueText="11.8 GB of 10 GB" />
    </div>
  );
}
