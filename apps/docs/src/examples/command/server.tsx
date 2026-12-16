import { Button } from "@openinary/design/button";
import { Command } from "@openinary/design/command";
import { Image } from "lucide-react";
import { useEffect, useState } from "react";

const FILES = ["hero-banner.jpg", "hero-mobile.jpg", "running-shoe.png", "product-tour.mp4", "team-photo.webp"];

// Stands in for your search endpoint.
const search = (query: string) =>
  new Promise<string[]>((resolve) => setTimeout(() => resolve(FILES.filter((f) => f.includes(query.toLowerCase()))), 600));

export default function CommandServer() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; files: string[] }>({ query: "", files: FILES });

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => search(query).then((files) => current && setFound({ query, files })), 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <>
      <Button onClick={() => setOpen(true)}>Find a file</Button>
      <Command
        open={open}
        onOpenChange={setOpen}
        placeholder="Search in Marketing assets"
        onQueryChange={setQuery}
        filter={false}
        loading={found.query !== query}
        empty="No file has this name"
        groups={[{ label: "Files", items: found.files.map((file) => ({ id: file, label: file, icon: <Image /> })) }]}
      />
    </>
  );
}
