import { Stat, StatGroup } from "@openinary/design/stat";

export default function StatGroupExample() {
  return (
    <StatGroup>
      <Stat label="Requests" value="1,284,090" delta={0.124} hint="Last 30 days" />
      <Stat label="Bandwidth" value="312" unit="GB" delta={-0.031} hint="Last 30 days" />
      <Stat label="Errors" value="0.4%" delta={0.22} better="down" hint="Last 30 days" />
      <Stat label="Cache hits" value="96%" delta={0.015} better="up" hint="Last 30 days" />
    </StatGroup>
  );
}
