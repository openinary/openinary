import { PageHero, SiteShell } from "@/components/site/shell";
import { ButtonLink } from "@/components/site/ui";
import { DOCS_URL } from "@openinary/site";

/** Any unknown URL: the site's own frame and theme, and two ways back. */
export default function NotFound() {
  return (
    <SiteShell>
      <PageHero
        center
        title="This page doesn't exist."
        lede="The link may be old, or mistyped. The home page and the docs are a click away."
        location="not_found"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/">Back to the home page</ButtonLink>
            <ButtonLink href={DOCS_URL} variant="secondary">
              Read the docs
            </ButtonLink>
          </div>
        }
      />
      <div className="pb-24" />
    </SiteShell>
  );
}
