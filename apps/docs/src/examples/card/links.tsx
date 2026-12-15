import { Badge } from "@openinary/design/badge";
import { Card } from "@openinary/design/card";
import { Cloud, HardDrive } from "lucide-react";

export default function CardLinks() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Card
        link={<a href="#marketing" />}
        icon={<Cloud />}
        title="Marketing assets"
        description="Amazon S3, eu-west-3"
        actions={
          <Badge size="small" tone="success">
            Connected
          </Badge>
        }
        footer={
          <>
            <span>12,480 files</span>
            <span>48.2 GB</span>
          </>
        }
      />
      <Card
        link={<a href="#product" />}
        icon={<HardDrive />}
        title="Product photos"
        description="On this server"
        footer={
          <>
            <span>932 files</span>
            <span>3.1 GB</span>
          </>
        }
      />
    </div>
  );
}
