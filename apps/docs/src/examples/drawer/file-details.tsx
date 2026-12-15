import { Button } from "@openinary/design/button";
import { Drawer, DrawerContent, DrawerTrigger } from "@openinary/design/drawer";
import { Copy, Download } from "lucide-react";

const DETAILS = [
  ["Folder", "campaigns/spring"],
  ["Type", "JPEG"],
  ["Dimensions", "2400 x 1350"],
  ["Size", "1.8 MB"],
  ["Uploaded", "4 Dec 2026"],
];

export default function DrawerFileDetails() {
  return (
    <Drawer>
      <DrawerTrigger render={<Button>Open details</Button>} />
      <DrawerContent
        title="hero-banner.jpg"
        description="Marketing assets"
        footer={
          <>
            <Button icon={<Download />}>Download</Button>
            <Button variant="primary" icon={<Copy />}>
              Copy URL
            </Button>
          </>
        }
      >
        <div className="aspect-video rounded-oi-md bg-linear-to-br from-oi-data-4 to-oi-data-5" role="img" aria-label="Preview of hero-banner.jpg" />
        <dl className="m-0 flex flex-col">
          {DETAILS.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-4 border-b border-oi-line-weak py-2 text-oi-meta last:border-0">
              <dt className="text-oi-ink-weak">{name}</dt>
              <dd className="m-0 min-w-0 truncate">{value}</dd>
            </div>
          ))}
        </dl>
      </DrawerContent>
    </Drawer>
  );
}
