import { Badge } from "@openinary/design/badge";
import { ScrollArea } from "@openinary/design/scroll-area";

const steps = ["w_1600", "h_900", "c_fill", "g_face", "q_80", "f_webp", "l_logo", "lg_southeast", "lo_80"];

export default function ScrollAreaHorizontal() {
  return (
    <ScrollArea aria-label="Transformation" orientation="horizontal" fade className="w-80 max-w-full">
      <div className="flex gap-2 pb-3">
        {steps.map((step) => (
          <Badge key={step} mono>
            {step}
          </Badge>
        ))}
      </div>
    </ScrollArea>
  );
}
