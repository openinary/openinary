import { Button } from "@openinary/design/button";
import { Command, type CommandGroup } from "@openinary/design/command";
import { Kbd } from "@openinary/design/kbd";
import { Boxes, ChartNoAxesColumn, FolderPlus, Image, KeyRound, Search, Upload } from "lucide-react";
import { useEffect, useState } from "react";

const GROUPS: CommandGroup[] = [
  {
    label: "Actions",
    items: [
      { id: "upload", label: "Upload files", icon: <Upload />, shortcut: <Kbd keys="U" />, keywords: ["add", "import"] },
      { id: "folder", label: "New folder", icon: <FolderPlus /> },
      { id: "key", label: "Create an API key", icon: <KeyRound />, keywords: ["token"] },
    ],
  },
  {
    label: "Files",
    items: [
      { id: "hero", label: "hero-banner.jpg", hint: "campaigns/spring", icon: <Image /> },
      { id: "shoe", label: "running-shoe.png", hint: "products", icon: <Image /> },
    ],
  },
  {
    label: "Go to",
    items: [
      { id: "buckets", label: "Buckets", icon: <Boxes />, keywords: ["storage"] },
      { id: "usage", label: "Usage", icon: <ChartNoAxesColumn />, keywords: ["billing", "bandwidth"] },
    ],
  },
];

export default function CommandBasic() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "j" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <Button icon={<Search />} shortcut={<Kbd keys={["mod", "J"]} />} aria-keyshortcuts="Meta+J Control+J" onClick={() => setOpen(true)}>
        Search
      </Button>
      <Command open={open} onOpenChange={setOpen} groups={GROUPS} placeholder="Search files and actions" />
    </>
  );
}
