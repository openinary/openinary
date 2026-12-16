import { Switch } from "@openinary/design/switch";

export default function SwitchSettings() {
  return (
    <ul className="mx-auto max-w-xl divide-y divide-oi-line-weak rounded-oi-lg border border-oi-line bg-oi-card">
      <li className="px-4 py-3">
        <Switch label="Automatic format" description="Serves AVIF or WebP to the browsers that read them." defaultChecked />
      </li>
      <li className="px-4 py-3">
        <Switch label="Signed URLs" description="A link without a valid signature answers 403." />
      </li>
      <li className="px-4 py-3">
        <Switch label="Usage alerts by email" />
      </li>
      <li className="px-4 py-3">
        <Switch label="Custom domain" description="Add a domain to the workspace first." disabled />
      </li>
    </ul>
  );
}
