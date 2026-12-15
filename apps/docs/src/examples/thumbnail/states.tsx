import { Button } from "@openinary/design/button";
import { Thumbnail } from "@openinary/design/thumbnail";
import { useState } from "react";

export default function ThumbnailStates() {
  const [src, setSrc] = useState("/docs/images/design/missing.webp");

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-end gap-5">
        <Thumbnail src={src} />
        <Thumbnail size="base" src={src} />
        <div className="w-40">
          <Thumbnail size="tile" src={src} />
        </div>
      </div>
      <Button size="small" onClick={() => setSrc("/docs/images/design/dish.webp")}>
        Try another file
      </Button>
    </div>
  );
}
