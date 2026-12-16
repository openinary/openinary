import { Badge } from "@openinary/design/badge";
import { Changelog, ChangelogEntry } from "@openinary/design/changelog";
import { List, ListItem } from "@openinary/design/list";

export default function ChangelogReleases() {
  return (
    <Changelog className="mx-auto max-w-[720px]">
      <ChangelogEntry
        date="2026-12-14"
        version="v0.12.0"
        title="A faster dashboard"
        level={4}
        id="v0-12-0"
        href="#v0-12-0"
        tags={
          <>
            <Badge size="small" tone="info">New</Badge>
            <Badge size="small">Dashboard</Badge>
          </>
        }
      >
        <p>The dashboard is now a static app. It opens in one request, and moving between screens no longer waits for the server.</p>
        <List>
          <ListItem>Folders keep their scroll position when you go back.</ListItem>
          <ListItem>The details of a file open beside the grid.</ListItem>
        </List>
      </ChangelogEntry>
      <ChangelogEntry date="2026-11-25" version="v0.10.0" title="Roles and single sign-on for self-hosted" level={4} tags={<Badge size="small" tone="info">New</Badge>}>
        <p>Invite people as admin, editor or viewer, and let them sign in with your identity provider.</p>
      </ChangelogEntry>
      <ChangelogEntry date="2026-11-16" version="v0.9.0" title="Video thumbnails" level={4} tags={<Badge size="small">Fix</Badge>}>
        <p>The poster of a vertical video keeps its ratio.</p>
      </ChangelogEntry>
    </Changelog>
  );
}
