import { Badge } from "@openinary/design/badge";
import { DetailItem, DetailList } from "@openinary/design/detail-list";
import { Link } from "@openinary/design/link";

const url = "https://media.example.com/marketing/2026/spring/hero-banner.jpg";

export default function DetailListFile() {
  return (
    <DetailList className="mx-auto max-w-md">
      <DetailItem label="Name">hero-banner.jpg</DetailItem>
      <DetailItem label="URL" copy={url} truncate>
        {url}
      </DetailItem>
      <DetailItem label="Type">
        <Badge size="small">JPEG</Badge>
      </DetailItem>
      <DetailItem label="Size">2.4 MB, 3840 x 2160</DetailItem>
      <DetailItem label="Bucket">
        <Link href="#marketing">Marketing assets</Link>
      </DetailItem>
      <DetailItem label="Checksum" mono copy="9f2c41d0b7a85e36">
        9f2c41d0b7a85e36
      </DetailItem>
      <DetailItem label="Alt text">Not set</DetailItem>
    </DetailList>
  );
}
