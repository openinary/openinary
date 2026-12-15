import { Button } from "@openinary/design/button";
import { Tooltip } from "@openinary/design/tooltip";

export default function TooltipHint() {
  return (
    <Tooltip content="Removes the 12 resized versions. The next visit makes them again." side="bottom">
      <Button>Clear cache</Button>
    </Tooltip>
  );
}
