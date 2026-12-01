import type { Metadata } from "next";

import { GitHubMark } from "@/components/site/header";
import { SecurityShot } from "@/components/site/resource-shots";
import { HomeSigned, SecBucket, SecKeys, SecTelemetry, SecUpload } from "@/components/site/solution-tiles";
import { FinalCta, PageHero, SiteShell, SkyStage, SplitHeading } from "@/components/site/shell";
import { ButtonLink, Container, H2, InfoTile, ShotTile, TextLink } from "@/components/site/ui";
import { DOCS_URL, REPO_URL } from "@openinary/site";

export const metadata: Metadata = {
  title: "Security | Openinary",
  description:
    "What Openinary does with your files, and what it never will: content-checked uploads, hashed keys, signed URLs, non-root containers and telemetry you can switch off.",
  alternates: { canonical: "/security" },
};

/** Every statement on this page is checked against apps/docs/security.mdx and the telemetry page. */
const updated = "12 November 2026";

const points = [
  {
    title: "Your files stay in the bucket you choose.",
    body: "Openinary reads your originals where they are. Transformed versions are a cache it can rebuild, so leaving means nothing to export.",
    shot: <SecBucket />,
    links: [
      { href: `${DOCS_URL}/configuration/storage`, label: "Connecting storage" },
      { href: `${DOCS_URL}/cloud/overview`, label: "How Cloud isolates buckets" },
    ],
  },
  {
    title: "Uploads are checked by what they are.",
    body: "The first bytes decide the type, not the extension or the declared one. Files are served back with that exact type and nosniff.",
    shot: <SecUpload />,
    links: [
      { href: `${DOCS_URL}/api-reference/files/upload`, label: "Upload validation" },
      { href: `${DOCS_URL}/security#upload-and-delivery`, label: "Why both halves matter" },
    ],
  },
  {
    title: "Keys are hashed. Passwords too.",
    body: "A key is shown once, then only its hash is kept. Passwords are scrypt-hashed. Keys can expire, and one click disables a leaked one.",
    shot: <SecKeys />,
    links: [
      { href: `${DOCS_URL}/security#api-keys`, label: "API keys" },
      { href: `${DOCS_URL}/security#database`, label: "What the database holds" },
    ],
  },
  {
    title: "Private files need a signed link.",
    body: "Your backend signs the URL with HMAC-SHA256. Edit one parameter and it stops working, checked in constant time.",
    shot: <HomeSigned />,
    links: [{ href: `${DOCS_URL}/media-transformations/signed-urls`, label: "Signed URLs" }],
  },
  {
    title: "Telemetry you can read, and switch off.",
    body: "Three anonymous events, listed in full. No file names, URLs or media. One variable turns them off.",
    shot: <SecTelemetry />,
    links: [{ href: `${DOCS_URL}/configuration/telemetry`, label: "Exactly what is sent" }],
  },
];

export default function SecurityPage() {
  return (
    <SiteShell>
      <PageHero
        title={
          <>
            Security you can check in the source.
          </>
        }
        lede="How files get in, how they are served, and what is stored about you. Every line checked against the code."
        location="security_hero"
        shot
        actions={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`${DOCS_URL}/security`} variant="secondary">
              The full detail in the docs
            </ButtonLink>
            <ButtonLink href={REPO_URL} data-track-event="github_clicked" data-track-prop-location="security_hero">
              Read the source
            </ButtonLink>
          </div>
        }
        note={`Last updated ${updated}`}
      />

      <SkyStage tone="clear">
        <SecurityShot />
      </SkyStage>

      <Container className="pt-[120px]">
        <H2>
          The short version.
        </H2>
        <ul className="mt-10 grid gap-x-[21px] gap-y-12 sm:grid-cols-2 lg:grid-cols-6">
          {points.map((p, i) => (
            <ShotTile key={p.title} shot={p.shot} title={p.title} body={p.body} className={i < 2 ? "lg:col-span-3" : "lg:col-span-2"} zoom={i < 2 ? "scale-[1.05] lg:scale-[1.3]" : undefined}>
              <div className="mt-4 flex flex-col items-start gap-2">
                {p.links.map((l) => (
                  <TextLink key={l.href} href={l.href}>
                    {l.label}
                  </TextLink>
                ))}
              </div>
            </ShotTile>
          ))}
        </ul>
      </Container>

      <Container className="pt-[120px]">
        <SplitHeading
          title="Two images. Pick the one your policy needs."
          aside="Neither needs a privileged container or extra capabilities. Mount /app/data with the host permissions you want."
        />
        <div className="mt-8 grid gap-3 md:grid-cols-2">
          <InfoTile title="openinary/openinary-api" badge="node, non-root" body="The API on its own. Runs as the unprivileged node user. Put your own reverse proxy in front." />
          <InfoTile title="openinary/openinary" badge="root" body="API, dashboard, nginx and supervisord in one. Processes run as root, so choose the API image if non-root is a requirement." />
        </div>
      </Container>

      <Container className="pt-[120px]">
        <H2>Open source, all of it.</H2>
        <div className="mt-8 grid gap-3 md:grid-cols-3">
          <InfoTile title="One command to install" body="create-openinary writes random secrets into your .env, so nothing ships with a default password." href={`${DOCS_URL}/quickstart`} />
          <InfoTile title="Nothing phones home" body="Except three anonymous telemetry events you can read in full and turn off." href={`${DOCS_URL}/configuration/telemetry`} />
          <InfoTile title="Patched runtime" body="The images run on Node.js 22, which still gets security updates." href={`${DOCS_URL}/changelog`} />
        </div>
      </Container>

      <Container className="pt-[120px]">
        <div className="grid gap-8 rounded-lg bg-tile p-6 md:grid-cols-2 md:p-12">
          <div>
            <H2>Read every line of it.</H2>
            <p className="mt-4 max-w-[400px] text-[13px] leading-5 text-ink-11">
              The engine, the dashboard and the hosted version are open source under the AGPL-3.0. You don&apos;t have
              to take this page&apos;s word for anything.
            </p>
            <ButtonLink href={REPO_URL} variant="secondary" className="mt-6">
              <GitHubMark /> openinary/openinary
            </ButtonLink>
          </div>
          <div>
            <H2>Found a problem?</H2>
            <p className="mt-4 max-w-[400px] text-[13px] leading-5 text-ink-11">
              Email what you found and how to reproduce it. Please give us a chance to fix it before you share it
              publicly.
            </p>
            <ButtonLink href="mailto:security@openinary.dev" variant="secondary" className="mt-6">
              security@openinary.dev
            </ButtonLink>
          </div>
        </div>
      </Container>

      <FinalCta location="security_cta" />
    </SiteShell>
  );
}
