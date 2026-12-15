import { ScrollArea } from "@openinary/design/scroll-area";
import { Folder } from "lucide-react";

const folders = ["blog", "brand", "campaigns", "docs", "emails", "events", "icons", "partners", "press", "products", "team"];

export default function ScrollAreaVertical() {
  return (
    <ScrollArea
      aria-label="Folders"
      fade
      className="h-52 w-60 max-w-full rounded-oi-lg border border-oi-line bg-oi-card"
    >
      <ul className="p-2">
        {folders.map((name) => (
          <li key={name} className="flex items-center gap-2 px-2 py-1.5 text-oi-meta">
            <Folder className="size-4 text-oi-ink-weak" />
            {name}
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}
