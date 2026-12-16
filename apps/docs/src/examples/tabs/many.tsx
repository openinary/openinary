import { Tabs, TabsList, TabsPanel, TabsTab } from "@openinary/design/tabs";

const sections = ["General", "Members", "Buckets", "API keys", "Domains", "Environments", "Activity", "Billing"];

export default function TabsMany() {
  return (
    <Tabs defaultValue="Domains" className="mx-auto max-w-xs">
      <TabsList aria-label="Workspace settings">
        {sections.map((name) => (
          <TabsTab key={name} value={name}>
            {name}
          </TabsTab>
        ))}
      </TabsList>
      {sections.map((name) => (
        <TabsPanel key={name} value={name}>
          {name} of the workspace.
        </TabsPanel>
      ))}
    </Tabs>
  );
}
