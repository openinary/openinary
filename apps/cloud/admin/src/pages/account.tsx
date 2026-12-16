"use client";

import { Avatar, I, Meter, Sec, Table, useDocumentTitle } from "@openinary/dashboard";
import { DEFAULT_PLAN, FEATURES, formatAmount, PLAN_IDS, PLANS } from "@openinary/plans";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type * as React from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/confirm-action";
import { Dot, Empty, Freshness, NoData } from "@/components/fields";
import { formatBytes, formatDate, formatMoney, unclaimedAgent } from "@/lib/utils";
import { adminFetch, orpc } from "@/utils/orpc";
import { Link, useParams, useRouter } from "@/lib/nav";

// Autumn's sandbox and live dashboards live under different paths; the panel
// points at whichever environment AUTUMN_SECRET_KEY on the server belongs to.
const AUTUMN_DASHBOARD = process.env.NEXT_PUBLIC_AUTUMN_DASHBOARD_URL ?? "https://app.useautumn.com/sandbox";

/**
 * This account's deliveries over the last seven days, in Axiom's query view.
 * The dataset is the one the server's delivery log writes (AXIOM_DATASET in
 * apps/cloud/server/wrangler.jsonc). Better Auth ids are alphanumeric, so
 * splicing one into the APL string needs no escaping.
 */
const axiomDeliveriesUrl = (userId: string) =>
  `https://app.axiom.co/openinary-cloud-wezt/query?initForm=${encodeURIComponent(
    JSON.stringify({
      apl: `['openinary-deliveries'] | where user_id == '${userId}'`,
      queryOptions: { quickRange: "7d" },
    }),
  )}`;

/** Links out to the system a section mirrors. */
function Out({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="admin-out">
      {children}
      <I n="ext" s="xs" />
    </a>
  );
}

/** Click to copy: the value, then a copy icon (the id and the email). */
function Copy({
  value,
  what,
  className,
  children,
}: {
  value: string;
  what: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={`admin-id ${className ?? ""}`}
      title={`Copy the ${what.toLowerCase()}`}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        toast.success(`${what} copied`);
      }}
    >
      {children}
      <I n="copy" s="xs" />
    </button>
  );
}

/** A card of the details column: a small title, then label/value rows. */
function Side({
  title,
  link,
  className,
  children,
}: {
  title: string;
  link?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`card ${className ?? ""}`}>
      <div className="hd admin-sidehd">
        <b>{title}</b>
        {link}
      </div>
      {children}
    </section>
  );
}

function Kv({ rows }: { rows: [React.ReactNode, React.ReactNode, string?][] }) {
  return (
    <dl className="kv">
      {rows.map(([k, v, key]) => (
        <div key={key ?? String(k)} style={{ display: "contents" }}>
          <dt className="trunc">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One state banner: red when service is cut, amber for the rest. */
function Banner({
  tone,
  icon,
  title,
  children,
  action,
}: {
  tone: "bad" | "warn";
  icon: string;
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={`card admin-banner ${tone}`} role={tone === "bad" ? "alert" : undefined}>
      <span className="admin-bannermark">
        <I n={icon} s="s" />
      </span>
      <div className="txt">
        <b>{title}</b>
        <div className="q" style={{ marginTop: 2 }}>
          {children}
        </div>
      </div>
      {action}
    </div>
  );
}

// Grey until it matters: amber near the limit, red at it.
// Same reading as the web app's request log: green OK, amber 4xx, red 5xx.
/** "14 déc., 22:49": a log's time, short enough to keep its column narrow. */
const shortTime = (v: string | number | Date) =>
  new Date(v).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

type Tone = "bad" | "warn" | "ok" | "off";
const httpTone = (s: number): Tone => (s >= 500 ? "bad" : s >= 400 ? "warn" : "ok");
const jobTone = (s: string): Tone => (s === "completed" ? "ok" : s === "error" ? "bad" : "off");

const meterColor = (p: number) => (p >= 100 ? "var(--red)" : p >= 80 ? "var(--amber)" : "var(--ink3)");

export default function UserPage() {
  const userId = String(useParams().id);
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = orpc.admin.get.queryOptions({ input: { userId } });
  const { data, isFetching, dataUpdatedAt, error } = useQuery(query);
  useDocumentTitle(data?.user.email ?? "Account");

  /**
   * Every action invalidates the whole fiche rather than patching a field: the
   * page must agree with the four systems behind it, and a locally-updated
   * badge that doesn't match what Autumn or the KV actually did is the one
   * thing it must never show.
   */
  const act = useMutation({
    mutationFn: async (run: () => Promise<unknown>) => run(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: query.queryKey }),
  });
  const run = (fn: () => Promise<unknown>) => act.mutateAsync(fn);

  if (!data) {
    return (
      <div className="page">
        <NoData error={error} rows={6} />
      </div>
    );
  }

  const { user, usage, billing, buckets, apiKeys, team, sessions, activity, attio } = data;
  const agentDeletesAt = unclaimedAgent(user.email, user.createdAt);

  // Suspension and ban are separate switches because they stop different
  // things: a ban only blocks sign-in, suspension cuts the CDN and API keys.
  const serviceAction = user.suspended ? (
    <ConfirmAction
      label="Resume service"
      trigger="sm"
      icon="play"
      disabled={act.isPending}
      title="Resume service for this account?"
      description="Undoes the suspension. The account is served again."
      consequences={[
        "Public CDN URLs start serving from every bucket again.",
        "All of its API keys are re-enabled, including any the customer had disabled themselves.",
        "If the account is over its CDN quota, the quota block returns within a minute.",
      ]}
      confirmLabel="Resume service"
      onConfirm={() => run(() => orpc.admin.unsuspend.call({ userId }))}
    />
  ) : (
    <ConfirmAction
      label="Suspend"
      trigger="sm"
      icon="pause"
      disabled={act.isPending}
      title="Suspend service for this account?"
      description="Stops serving the account without locking them out of their own data."
      consequences={[
        "Public CDN URLs return 403 for every one of its buckets.",
        "All of its API keys stop authenticating: uploads and integrations break.",
        "They can still sign in and see their dashboard. Use Ban sign-in for that.",
        "Reversible at any time.",
      ]}
      confirmLabel="Suspend service"
      onConfirm={() => run(() => orpc.admin.suspend.call({ userId }))}
    />
  );

  const banAction = user.banned ? (
    <ConfirmAction
      label="Lift ban"
      trigger="sm"
      icon="lock"
      disabled={act.isPending}
      title="Let this account sign in again?"
      description="Removes the ban. Existing sessions are not restored: they sign in fresh."
      consequences={[
        "Sign-in works again, by emailed code as usual.",
        "Nothing else changes: if the account is suspended, it stays suspended.",
      ]}
      confirmLabel="Lift ban"
      onConfirm={() => run(() => orpc.admin.unban.call({ userId }))}
    />
  ) : (
    <ConfirmAction
      label="Ban"
      trigger="sm"
      icon="lock"
      disabled={act.isPending}
      title="Ban this account from signing in?"
      description="Locks the person out of the dashboard. It does not stop the service."
      consequences={[
        "Sign-in is refused and every live session is dropped immediately.",
        "Their CDN URLs keep serving and their API keys keep working. Use Suspend service to stop that.",
        "Reversible at any time.",
      ]}
      field={{ label: "Reason (optional, stored on the account)" }}
      confirmLabel="Ban sign-in"
      onConfirm={(reason) => run(() => orpc.admin.ban.call({ userId, reason: reason || undefined }))}
    />
  );

  return (
    <div className="page">
      {/* Who: the one thing read first, with the two everyday actions. */}
      <header className="admin-hero">
        <Avatar name={user.name} size={40} />
        <div className="who">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h1 style={{ minWidth: 0, display: "flex" }}>
              <Copy value={user.email} what="Email" className="admin-copy-ink">
                <span className="trunc">{user.email}</span>
              </Copy>
            </h1>
            <span className="badge">{usage.planName ?? "Free"}</span>
            {user.suspended && <Dot tone="bad">Suspended</Dot>}
            {user.banned && <Dot tone="warn">Banned</Dot>}
            {agentDeletesAt && <Dot tone="warn">Unclaimed agent</Dot>}
            {!user.suspended && !user.banned && !agentDeletesAt && <Dot tone="ok">Active</Dot>}
          </div>
          <div className="sub">
            <span>{user.name}</span>
            <span aria-hidden>·</span>
            <span>Joined {formatDate(user.createdAt)}</span>
            <span aria-hidden>·</span>
            <Copy value={userId} what="User id" className="mono">
              {userId}
            </Copy>
            <span aria-hidden>·</span>
            <Freshness isFetching={isFetching} updatedAt={dataUpdatedAt} />
          </div>
        </div>
        <div className="acts">
          <ConfirmAction
            label="Change plan"
            icon="receipt"
            disabled={act.isPending}
            title="Move this account to another plan?"
            description="Attaches the plan directly in Autumn, with no Stripe checkout."
            consequences={[
              "No payment is collected and no card is requested.",
              "If the plan prices overage, that overage cannot be billed until the customer adds a card themselves.",
              "Only meaningful for free or deliberately comped plans.",
            ]}
            field={{
              label: "Plan",
              defaultValue: PLAN_IDS.find((id) => id === usage.planId) ?? DEFAULT_PLAN,
              required: true,
              options: PLAN_IDS.map((id) => ({ value: id, label: `${PLANS[id].name} (${id})` })),
            }}
            confirmLabel="Change plan"
            onConfirm={(planId) => run(() => orpc.admin.setPlan.call({ userId, planId }))}
          />
          {/* Straight to better-auth's endpoint rather than through oRPC: the
              answer *is* the Set-Cookie that swaps this browser's session. A
              banned account cannot get a session at all. */}
          <ConfirmAction
            label="Impersonate"
            trigger="pri"
            icon="user"
            disabled={act.isPending || Boolean(user.banned)}
            title="Open the dashboard as this account?"
            description="Signs this browser in as them on the customer dashboard, to see exactly what they see."
            consequences={[
              "Everything you do there is done as them, on their live account.",
              "This panel stays locked until you click Stop impersonating in the dashboard.",
              "The impersonation ends on its own after one hour, and you sign in again.",
            ]}
            confirmLabel="Impersonate"
            onConfirm={async () => {
              await adminFetch("/api/auth/admin/impersonate-user", {
                method: "POST",
                body: JSON.stringify({ userId }),
              });
              window.location.assign(process.env.NEXT_PUBLIC_APP_URL ?? "/");
            }}
          />
        </div>
      </header>

      {/* Anything unusual about the account, before anything else. */}
      {(user.suspended || user.banned || agentDeletesAt) && (
        <div className="admin-banners">
          {user.suspended && (
            <Banner tone="bad" icon="pause" title="Service suspended" action={serviceAction}>
              Its CDN URLs return 403 and its API keys are disabled. The customer can still sign in.
            </Banner>
          )}
          {user.banned && (
            <Banner tone="warn" icon="lock" title="Sign-in banned" action={banAction}>
              {user.banReason ? `Reason: ${user.banReason}. ` : ""}
              {user.banExpires ? `Until ${formatDate(user.banExpires)}. ` : ""}
              The service keeps running.
            </Banner>
          )}
          {agentDeletesAt && (
            <Banner tone="warn" icon="bot" title="Unclaimed agent account">
              Opened by a coding agent and not claimed yet. The server deletes it on {formatDate(agentDeletesAt)}.
            </Banner>
          )}
        </div>
      )}

      <div className="admin-fiche">
        <div className="admin-main">
          <Sec title="Usage" meta={usage.renewsAt ? `Renews ${formatDate(usage.renewsAt)}` : undefined} />
          <div className="card stats admin-stats">
            {FEATURES.map((feature) => {
              const b = usage.features[feature.id];
              const p = b.unlimited || !b.granted ? 0 : Math.min(100, Math.round((b.used / b.granted) * 100));
              return (
                <div key={feature.id} className="stat">
                  <div className="k">
                    {feature.label}
                    {!b.unlimited && (
                      <span className="num" style={{ color: p >= 100 ? "var(--red)" : p >= 80 ? "var(--amber-ink)" : "var(--ink3)", fontWeight: p >= 80 ? 500 : undefined }}>
                        {p}%
                      </span>
                    )}
                  </div>
                  <div className="v">
                    {b.unlimited ? "Unlimited" : formatAmount(feature, b.used)}
                    {!b.unlimited && <small>of {formatAmount(feature, b.granted)}</small>}
                  </div>
                  {!b.unlimited && (
                    <div className="s">
                      <Meter p={Math.max(p, b.used ? 2 : 0)} color={meterColor(p)} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <Sec title="Buckets" meta={buckets.length} />
          <Table
            rows={buckets}
            rowKey={(b) => b.id}
            onRow={(b) => router.push(`/users/${userId}/buckets/${b.id}`)}
            empty="No buckets."
            cols={[
              {
                h: "Name",
                w: "minmax(0,1fr)",
                cell: (b) => (
                  <>
                    <span className="ficon">
                      <I n="db" s="xs" />
                    </span>
                    <Link href={`/users/${userId}/buckets/${b.id}`} className="trunc">
                      {b.name}
                    </Link>
                  </>
                ),
              },
              { h: "Size", w: "110px", r: true, cell: (b) => <span className="num">{formatBytes(b.storageBytes)}</span> },
              { h: "Files", w: "90px", r: true, cell: (b) => <span className="num q">{b.storageFileCount.toLocaleString()}</span> },
              { h: "", w: "24px", r: true, cell: () => <I n="right" s="xs" className="f" /> },
            ]}
            mobile={{
              primary: (b) => b.name,
              sub: [(b) => `${b.storageFileCount.toLocaleString()} files`],
              tr: (b) => formatBytes(b.storageBytes),
            }}
          />

          <Sec title="API keys" meta={apiKeys.length} />
          <Table
            rows={apiKeys}
            rowKey={(k) => k.id}
            empty="No keys."
            cols={[
              { h: "Name", w: "minmax(0,1fr)", cell: (k) => <span className="trunc">{k.name ?? "Unnamed key"}</span> },
              { h: "Key", w: "120px", cell: (k) => <span className="mono f">{k.start ? `${k.start}…` : "-"}</span> },
              { h: "Requests", w: "100px", r: true, cell: (k) => <span className="num">{k.requestCount.toLocaleString()}</span> },
              {
                h: "Status",
                w: "90px",
                r: true,
                cell: (k) => (k.enabled ? <Dot tone="ok">Enabled</Dot> : <Dot tone="off">Disabled</Dot>),
              },
            ]}
            mobile={{
              primary: (k) => k.name ?? "Unnamed key",
              sub: [(k) => `${k.requestCount.toLocaleString()} requests`],
              tr: (k) => (k.enabled ? <Dot tone="ok">Enabled</Dot> : <Dot tone="off">Disabled</Dot>),
            }}
          />

        </div>

        <aside className="admin-side">
          <Side title="Access">
            <div className="row">
              <div className="t">
                <b>Service</b>
                <span className="f">{user.suspended ? "Suspended" : "Serving CDN and API"}</span>
              </div>
              {serviceAction}
            </div>
            <div className="row">
              <div className="t">
                <b>Sign-in</b>
                <span className="f">{user.banned ? "Banned" : "Allowed"}</span>
              </div>
              {banAction}
            </div>
          </Side>

          <Side title="Billing" link={<Out href={`${AUTUMN_DASHBOARD}/customers/${userId}`}>Autumn</Out>}>
            {billing ? (
              <>
                <Kv
                  rows={[
                    ["Plan", usage.planName ?? "Free"],
                    ...(usage.cancelsAt ? [["Cancels", formatDate(usage.cancelsAt)] as [string, string]] : []),
                    ["Card", billing.hasPaymentMethod ? "On file" : <span key="c" className="f">None</span>],
                    ["Stripe", <span key="s" className="mono f">{billing.stripeId ?? "-"}</span>],
                  ]}
                />
                {billing.invoices.length > 0 && (
                  <Kv
                    rows={billing.invoices.map((invoice) => [
                      formatDate(invoice.createdAt).split(",")[0],
                      invoice.hostedInvoiceUrl ? (
                        <a className="admin-quiet" href={invoice.hostedInvoiceUrl} target="_blank" rel="noreferrer">
                          {formatMoney(invoice.total, invoice.currency)}
                        </a>
                      ) : (
                        formatMoney(invoice.total, invoice.currency)
                      ),
                      `${invoice.createdAt}-${invoice.total}`,
                    ])}
                  />
                )}
              </>
            ) : (
              <Empty>Autumn is unreachable.</Empty>
            )}
          </Side>

          <Side title={`Team · ${team.members.length + team.memberOf.length}`}>
            {team.members.length === 0 && team.memberOf.length === 0 ? (
              <Empty>Solo account.</Empty>
            ) : (
              <Kv
                rows={[
                  ...team.members.map((m) => [m.email, <span key="r" className="f">{m.role}</span>, m.userId] as [string, React.ReactNode, string]),
                  ...team.memberOf.map(
                    (t) =>
                      [
                        <Link key="n" href={`/users/${t.accountId}`} className="admin-quiet">
                          {t.name}
                        </Link>,
                        <span key="r" className="f">member, {t.role}</span>,
                        t.accountId,
                      ] as [React.ReactNode, React.ReactNode, string],
                  ),
                ]}
              />
            )}
          </Side>

          <Side title={`Sessions · ${sessions.length}`}>
            {sessions.length === 0 ? (
              <Empty>No live sessions.</Empty>
            ) : (
              <Kv
                rows={sessions.map((s) => [
                  <span key="ip" className="mono">{s.ipAddress ?? "unknown ip"}</span>,
                  <span key="e" className="f">until {formatDate(s.expiresAt).split(",")[0]}</span>,
                  s.id,
                ])}
              />
            )}
          </Side>

          <Side title="CRM" link={attio ? <Out href={attio.url}>Attio</Out> : undefined}>
            {attio ? (
              <Kv
                rows={[
                  ["Name", attio.name ?? "-"],
                  ["Added", formatDate(attio.createdAt).split(",")[0]],
                ]}
              />
            ) : (
              <Empty>Not in Attio.</Empty>
            )}
          </Side>

          <Side title="Danger zone" className="admin-danger">
            <div className="row" style={{ alignItems: "flex-start" }}>
              <div className="t">
                <span className="f">
                  Erases the account from R2, the database, Autumn, Stripe, Attio and Loops. No undo.
                </span>
              </div>
            </div>
            <div className="row">
              <ConfirmAction
                label="Delete account"
                trigger="sm danger"
                icon="trash"
                destructive
                confirmWith={user.email}
                title="Delete this account everywhere?"
                description="Erases the customer from every system they exist in. There is no undo."
                consequences={[
                  "Every file and cached transform in all of their buckets, from R2.",
                  "Their rows in the database: buckets, API keys, sessions, video jobs.",
                  "Their delivery log, and their entry in the CDN owner cache.",
                  "Their Autumn customer, and the Stripe customer behind it.",
                  "Their record in Attio, if they have one.",
                  "Their Loops contact, which also stops any email sequence mid-flight.",
                ]}
                confirmLabel="Delete account"
                onConfirm={async () => {
                  await adminFetch(`/admin/users/${userId}`, { method: "DELETE" });
                  toast.success("Account deleted");
                  router.push("/");
                }}
              />
            </div>
          </Side>
        </aside>

          {/* Under the main column, beside the details: no hole when the
              details column is the taller one. Compact columns so the logs
              stay tables at this width. */}
          <div className="admin-activity">
          <Sec
            title="Recent deliveries"
            meta={activity.deliveries.length}
            acts={<Out href={axiomDeliveriesUrl(userId)}>Open in Axiom</Out>}
          />
          <Table
            rows={activity.deliveries}
            rowKey={(e) => `${e.t}-${e.p}`}
            empty="Nothing served recently."
            cols={[
              { h: "Time", w: "104px", cell: (e) => <span className="mono q">{shortTime(e.t)}</span> },
              { h: "Status", w: "68px", cell: (e) => <Dot tone={httpTone(e.s)}>{e.s}</Dot> },
              { h: "Path", w: "minmax(0,1fr)", cell: (e) => <span className="mono trunc">{e.p}</span> },
              { h: "Cache", w: "52px", cell: (e) => <span className="mono f">{e.c}</span> },
              { h: "Billed", w: "48px", r: true, cell: (e) => <span className="num q">{e.cdn + e.img}</span> },
            ]}
            mobile={{
              primary: (e) => <span className="mono trunc">{e.p}</span>,
              sub: [(e) => <span className="mono">{formatDate(e.t)}</span>, (e) => e.c],
              tr: (e) => <Dot tone={httpTone(e.s)}>{e.s}</Dot>,
            }}
          />

          <Sec title="Video jobs" meta={activity.videoJobs.length} />
          <Table
            rows={activity.videoJobs}
            rowKey={(j) => j.id}
            empty="No video jobs."
            cols={[
              { h: "Time", w: "104px", cell: (j) => <span className="mono q">{shortTime(j.createdAt)}</span> },
              { h: "Status", w: "104px", cell: (j) => <Dot tone={jobTone(j.status)}>{j.status}</Dot> },
              { h: "Path", w: "minmax(0,1fr)", cell: (j) => <span className="mono trunc">{j.path}</span> },
              { h: "Seconds", w: "64px", r: true, cell: (j) => <span className="num q">{j.seconds ?? "-"}</span> },
              { h: "Metered", w: "64px", r: true, cell: (j) => <span className="q">{j.metered ? "Yes" : "No"}</span> },
            ]}
            mobile={{
              primary: (j) => <span className="mono trunc">{j.path}</span>,
              sub: [(j) => <span className="mono">{formatDate(j.createdAt)}</span>, (j) => (j.seconds != null ? `${j.seconds}s` : null)],
              tr: (j) => <Dot tone={jobTone(j.status)}>{j.status}</Dot>,
            }}
          />
        </div>
      </div>

    </div>
  );
}
