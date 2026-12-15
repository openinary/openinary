import { type DateRange, DateRangePicker } from "@openinary/design/date-range-picker";
import { useState } from "react";

export default function DateRangePickerPresets() {
  const [period, setPeriod] = useState<DateRange | null>({ start: "2026-12-01", end: "2026-12-09" });

  return (
    <div className="flex items-center gap-3">
      <h3 className="text-oi-h3 text-oi-ink">Deliveries</h3>
      <DateRangePicker className="w-56" aria-label="Period" value={period} onValueChange={setPeriod} />
    </div>
  );
}
