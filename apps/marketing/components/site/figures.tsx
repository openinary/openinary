import { Container, H3 } from "@/components/site/ui";
import type { Month, Transparency } from "@/lib/transparency";
import { cn } from "@/lib/utils";

const number = new Intl.NumberFormat("en-US");
const monthName = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });

/** Every figure we publish, on /sponsors: the audience first, then who runs it and the community. */
export function Figures({ github, usage, selfHosted, cloud, railway }: Transparency) {
  return (
    <>
      <Section title="Traffic" source="PostHog and Railway" note="Known bots and crawlers are left out.">
        <Tiles>
          <Stat label="Visitors, 90 days" value={usage && number.format(usage.visitors)} />
          <Stat label="Page views, 90 days" value={usage && number.format(usage.views)} />
          <Stat label="Sign-ups, 90 days" value={usage && number.format(usage.signups)} />
          <Stat label="Railway deploys" value={railway && number.format(railway.deploys)} />
        </Tiles>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Chart title="Visitors" note="Per month" data={usage?.visitorsByMonth} format={number.format} />
          <Chart title="Cloud sign-ups" note="Per month" data={usage?.signupsByMonth} format={number.format} />
        </div>
      </Section>

      <Section
        title="Self-hosted servers"
        source="Telemetry"
        note="Installed counts new servers. Active means at least one anonymous heartbeat in the period: version and storage type, no content, no IPs. Servers with OPENINARY_TELEMETRY=false aren't counted, so these are floors."
      >
        <Tiles>
          <Stat label="Installed, all time" value={selfHosted && number.format(selfHosted.installs)} />
          <Stat label="Installed, 90 days" value={selfHosted && number.format(selfHosted.installs90d)} />
          <Stat label="Active, 90 days" value={selfHosted && number.format(selfHosted.active90d)} />
          <Stat label="Up for over 90 days" value={selfHosted && number.format(selfHosted.longRunning)} />
        </Tiles>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Chart title="Servers active" note="Per month" data={selfHosted?.activeByMonth} format={number.format} />
          <Chart title="New installs" note="Per month" data={selfHosted?.installsByMonth} format={number.format} />
        </div>
      </Section>

      <Section title="Cloud" source="Autumn and PostHog" note="Uploads and deliveries count files: an image served by the CDN is one delivery.">
        <Tiles>
          <Stat label="Users" value={cloud && number.format(cloud.users)} />
          <Stat label="Active users, 90 days" value={usage && number.format(usage.activeUsers)} />
          <Stat label="Uploads, 90 days" value={usage && number.format(usage.uploads)} />
          <Stat label="Deliveries, 90 days" value={cloud?.deliveries == null ? null : number.format(cloud.deliveries)} />
        </Tiles>
        <div className="mt-3 grid">
          <Chart title="Cloud users" note="Running total" data={cloud?.usersByMonth} format={number.format} />
        </div>
      </Section>

      <Section title="Community" source="GitHub">
        <Tiles>
          <Stat label="Stars" value={github && number.format(github.stars)} />
          <Stat label="Contributors" value={github && number.format(github.contributors)} />
          <Stat label="Merged pull requests" value={github && number.format(github.mergedPrs)} />
          <Stat label="Releases" value={github && number.format(github.releases)} />
          <Stat label="Forks" value={github && number.format(github.forks)} />
          <Stat label="Open issues" value={github && number.format(github.openIssues)} />
        </Tiles>
      </Section>

      <Container className="pt-10 text-[12px] text-ink-10">
        Figures are refreshed every hour. A source that can&apos;t be reached shows n/a until it answers again.
      </Container>
    </>
  );
}

/** A title, the source in small type next to it, and fine print under the figures. */
function Section({
  title,
  source,
  note,
  children,
}: {
  title: string;
  source: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <Container className="pt-16">
      <div className="flex items-baseline justify-between gap-4">
        <H3>{title}</H3>
        <span className="text-[12px] text-ink-10">From {source}</span>
      </div>
      <div className="mt-5">{children}</div>
      {note ? <p className="mt-3 max-w-[640px] text-[12px] leading-[18px] text-ink-10">{note}</p> : null}
    </Container>
  );
}

/** Six figures in three columns; four in four. */
function Tiles({ children }: { children: React.ReactNode }) {
  const four = Array.isArray(children) && children.filter(Boolean).length === 4;
  return <div className={cn("grid grid-cols-2 gap-3", four ? "lg:grid-cols-4" : "md:grid-cols-3")}>{children}</div>;
}

/** One figure. Null means the source didn't answer: "n/a", not a zero. */
function Stat({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="rounded-lg bg-tile p-4 md:p-5">
      <p className="text-[12px] text-ink-10">{label}</p>
      <p className="mt-2 text-[28px] leading-8 font-normal tracking-[-0.04em] text-ink-12 tabular-nums md:text-[32px] md:leading-9">
        {value ?? "n/a"}
      </p>
    </div>
  );
}

/** Twelve months as bars, drawn on the server: no chart library. */
function Chart({
  title,
  note,
  data,
  format,
}: {
  title: string;
  note: string;
  data: Month[] | undefined;
  format: (n: number) => string;
}) {
  const max = Math.max(1, ...(data ?? []).map((d) => d.value));
  return (
    <figure className="mt-3 rounded-lg bg-tile p-4 md:p-5">
      <figcaption className="flex items-baseline justify-between gap-4">
        <span className="text-[13px] font-medium text-ink-12">{title}</span>
        <span className="text-[12px] text-ink-10">{note}</span>
      </figcaption>
      {data ? (
        <>
          <div className="mt-5 flex h-40 items-end gap-1.5" role="img" aria-label={`${title}, ${note.toLowerCase()}: ${data.map((d) => `${monthName(d.month)} ${format(d.value)}`).join(", ")}`}>
            {data.map((d, i) => (
              <div key={d.month} className="group relative flex h-full flex-1 items-end">
                <div
                  className={cn("w-full rounded-t-[4px] transition-colors", i === data.length - 1 ? "bg-ink-12" : "bg-ink-6 group-hover:bg-ink-9")}
                  style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }}
                />
                <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 rounded-md bg-ink-12 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-page tabular-nums group-hover:block">
                  {format(d.value)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5 text-[10px] text-ink-10" aria-hidden>
            {data.map((d) => (
              <span key={d.month} className="flex-1 text-center">
                {monthName(d.month)}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-5 grid h-40 place-items-center text-[13px] text-ink-10">Not available right now.</p>
      )}
    </figure>
  );
}
