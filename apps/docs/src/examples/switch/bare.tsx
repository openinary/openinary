import { Switch } from "@openinary/design/switch";

export default function SwitchBare() {
  return (
    <div className="flex items-center gap-6">
      <Switch aria-label="Webhook for uploads" />
      <Switch aria-label="Webhook for deletions" defaultChecked />
      <Switch aria-label="Webhook for usage" disabled />
      <Switch aria-label="Webhook for members" disabled defaultChecked />
    </div>
  );
}
