import { Tabs, TabsList, TabsPanel, TabsTab } from "@openinary/design/tabs";
import { Code, Image } from "lucide-react";

export default function TabsSegmented() {
  return (
    <Tabs defaultValue="url" className="mx-auto max-w-md">
      <TabsList aria-label="How to use the image" variant="segmented">
        <TabsTab value="url" icon={<Image />}>
          URL
        </TabsTab>
        <TabsTab value="html" icon={<Code />}>
          HTML
        </TabsTab>
      </TabsList>
      <TabsPanel value="url" className="font-oi-mono text-[12px] break-all">
        https://media.example.com/t/w_800,f_webp/hero-banner.jpg
      </TabsPanel>
      <TabsPanel value="html" className="font-oi-mono text-[12px] break-all">
        {'<img src="https://media.example.com/t/w_800,f_webp/hero-banner.jpg" width="800" alt="" />'}
      </TabsPanel>
    </Tabs>
  );
}
