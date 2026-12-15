import { Tabs, TabsList, TabsPanel, TabsTab } from "@openinary/design/tabs";

export default function TabsUnderline() {
  return (
    <Tabs defaultValue="files">
      <TabsList aria-label="Marketing assets">
        <TabsTab value="files" count="1,240">
          Files
        </TabsTab>
        <TabsTab value="usage">Usage</TabsTab>
        <TabsTab value="settings">Settings</TabsTab>
      </TabsList>
      <TabsPanel value="files">The last upload was hero-banner.jpg, 4 minutes ago.</TabsPanel>
      <TabsPanel value="usage">48.2 GB stored, 312 GB delivered this month.</TabsPanel>
      <TabsPanel value="settings">Public bucket on Amazon S3, in eu-west-3.</TabsPanel>
    </Tabs>
  );
}
