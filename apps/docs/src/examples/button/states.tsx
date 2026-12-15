import { Button } from "@openinary/design/button";
import { LayoutGrid, ListFilter } from "lucide-react";
import { useState } from "react";

export default function ButtonStates() {
  const [saving, setSaving] = useState(false);
  const [filtered, setFiltered] = useState(true);
  const [grid, setGrid] = useState(true);

  const save = () => {
    setSaving(true);
    setTimeout(() => setSaving(false), 1800);
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button variant="primary" loading={saving} onClick={save}>
        Save changes
      </Button>
      <Button disabled>Save changes</Button>
      <Button active={filtered} aria-pressed={filtered} icon={<ListFilter />} onClick={() => setFiltered(!filtered)}>
        Filters
      </Button>
      <Button
        variant="ghost"
        icon={<LayoutGrid />}
        active={grid}
        aria-pressed={grid}
        onClick={() => setGrid(!grid)}
      >
        Grid
      </Button>
    </div>
  );
}
