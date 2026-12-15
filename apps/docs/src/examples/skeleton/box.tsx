import { DetailItem, DetailList } from "@openinary/design/detail-list";
import { SkeletonBox } from "@openinary/design/skeleton";

export default function SkeletonBoxes() {
  return (
    <DetailList className="mx-auto max-w-sm">
      <DetailItem label="Bucket">Product photos</DetailItem>
      <DetailItem label="Files">
        <SkeletonBox width={50} />
      </DetailItem>
      <DetailItem label="Storage">
        <SkeletonBox width={78} />
      </DetailItem>
    </DetailList>
  );
}
