import { Meter } from "@openinary/design/meter";
import { Stat, StatGroup } from "@openinary/design/stat";

export default function StatLimit() {
  return (
    <StatGroup className="mx-auto max-w-lg">
      <Stat
        label="Storage"
        value="92.4"
        unit="of 100 GB"
        hint={<Meter hideLabel label="Storage" value={92.4} valueText="92.4 GB of 100 GB" />}
      />
      <Stat
        label="Members"
        value="4"
        unit="of 10"
        hint={<Meter hideLabel label="Members" value={4} max={10} valueText="4 of 10" />}
      />
    </StatGroup>
  );
}
