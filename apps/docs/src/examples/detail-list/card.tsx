import { Card } from "@openinary/design/card";
import { DetailItem, DetailList } from "@openinary/design/detail-list";

export default function DetailListCard() {
  return (
    <Card title="Webhook" className="mx-auto max-w-md">
      <DetailList labelWidth={80}>
        <DetailItem label="Address">
          https://hooks.example.com/openinary/workspaces/marketing/files/uploaded-and-transformed
        </DetailItem>
        <DetailItem label="Events">File uploaded, file deleted</DetailItem>
      </DetailList>
    </Card>
  );
}
