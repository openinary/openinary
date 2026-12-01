import { parseChangelog } from "@openinary/site/changelog";

import { CHANGELOG_MDX } from "@/lib/generated/sources";
import type { Metadata } from "next";

import { ChangelogList, type Entry } from "@/app/changelog/changelog-list";
import { PageHero, SiteShell } from "@/components/site/shell";
import { ButtonLink, Container } from "@/components/site/ui";
import { REPO_URL } from "@openinary/site";
import { StartLabel } from "@/components/site/signed-in";

export const metadata: Metadata = {
  title: "Changelog | Openinary",
  description: "New features, improvements and fixes in Openinary, written up the day they ship.",
  alternates: { canonical: "/changelog" },
};

export default function ChangelogPage() {
  const entries: Entry[] = parseChangelog(CHANGELOG_MDX);
  return (
    <SiteShell>
      <PageHero
        title="What's new in Openinary."
        lede="Written up the day it ships."
        location="changelog_hero"
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`${REPO_URL}/releases`} variant="secondary">
              GitHub releases
            </ButtonLink>
            <ButtonLink href="https://app.openinary.dev" data-track-event="cloud_cta_clicked" data-track-prop-location="changelog_hero">
              <StartLabel />
            </ButtonLink>
          </div>
        }
      />
      <Container className="max-w-[728px] pb-24">
        <ChangelogList entries={entries} />
      </Container>
    </SiteShell>
  );
}
