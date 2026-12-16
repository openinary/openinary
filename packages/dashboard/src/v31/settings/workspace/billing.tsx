"use client";

/**
 * Settings > Billing, Cloud only (prototype billing()): the plan card, usage
 * over the billing period (spend or one feature, with the rest of the period
 * projected at today's pace), the per-feature table, and Stripe for invoices.
 * Cloud computes the figures (Autumn, PAYG rules); this draws them.
 */
import { useState } from "react";
import { Skeleton } from "skullet/react";

import { Btn, cx, I, Meter, Sec, Seg, Sk } from "../../primitives";
import { useViewport } from "../../viewport";
import { SettingsPage } from "../account/frame";
import { axis, BarChart } from "./chart";
import { Table } from "./table";

const HATCH = "repeating-linear-gradient(135deg,var(--line3) 0 2px,var(--soft) 2px 5px)";
const COLORS: Record<string, [string, string]> = {
  storage_mb: ["#9db7ef", "#6f93e4"],
  image_transformations: ["#2257c7", "#173f96"],
  video_processing_seconds: ["#14b8a6", "#0f766e"],
  cdn_requests: ["#f59e0b", "#b45309"],
};

// Drawn under the skeletons while loading, never shown: a period half way through, with some usage each day.
const SAMPLE_PERIOD: BillPeriod = {
  labels: Array.from({ length: 30 }, (_, i) => `Nov ${i + 1}`),
  today: 18,
  start: "Nov 1",
  end: "Nov 30",
};
const SAMPLE_DAILY = Array.from({ length: 19 }, (_, i) => 20 + ((i * 29) % 90));

export const usd = (x: number) => (x > 0 && x < 0.01 ? "<$0.01" : `$${x.toFixed(2)}`);

export type BillFeature = {
  id: string;
  label: string;
  /** The tab: "Transformations", "CDN". */
  tab: string;
  used: number;
  /** Free's allowance; null on pay as you go. */
  granted: number | null;
  format: (n: number) => string;
  /** Dollars at the pay as you go price, so far. */
  cost: number;
  price: string;
  resets: boolean;
  /** Per day of the period so far. Empty when there is no day by day history (storage): the tab shows today's figure. */
  daily: number[];
  /** Free only: the allowance is used up. */
  paused: boolean;
  pausedSince?: string | null;
  /** Free only: when it runs out at this pace. */
  pausesAround?: string | null;
};

export type BillPeriod = {
  /** Day labels for the whole period, first to last. */
  labels: string[];
  /** Index of today in labels. */
  today: number;
  start: string;
  end: string;
};

export type BillCallout = {
  tone: "danger" | "warning" | "neutral" | "info";
  title: string;
  text: React.ReactNode;
  action?: { label: string; onClick: () => void; pri?: boolean; busy?: boolean };
};

export type BillPlan = {
  metered: boolean;
  name: string;
  desc: string;
  /** "Next invoice Dec 14", "Ends Jan 2". */
  aside?: string | null;
};

export type BillSpend = {
  used: number;
  included: number;
  minimum: number;
  /** Null until there are enough days to project. */
  projected: number | null;
  bill: number | null;
  /** The day the included usage ran out, when it did. */
  includedUsedOn: string | null;
  /** Per day of the period so far, dollars per feature id. */
  daily: Record<string, number[]>;
};

export function BillingScreen({
  loading,
  error,
  onRetry,
  plan,
  canBill,
  period: loadedPeriod,
  features: loadedFeatures,
  spend: loadedSpend,
  payment,
  callout,
  paygEstimate,
  paygIncluded = 5,
  onUpgrade,
  onPortal,
  portalPending,
  pricingUrl,
}: {
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  plan: BillPlan;
  canBill: boolean;
  period: BillPeriod | null;
  features: BillFeature[];
  spend: BillSpend | null;
  payment: { text: string | null; note?: string | null; missing: boolean; loading: boolean } | null;
  callout: BillCallout | null;
  /** Free: the same usage on pay as you go, this month. */
  paygEstimate: number;
  /** Dollars of usage the pay as you go minimum includes. */
  paygIncluded?: number;
  onUpgrade?: () => void;
  onPortal: () => void;
  portalPending: boolean;
  pricingUrl: string;
}) {
  const vp = useViewport();
  // While loading, the real markup is drawn from sample days under the skeleton.
  const period = loading ? (loadedPeriod ?? SAMPLE_PERIOD) : loadedPeriod;
  const features = loading ? loadedFeatures.map((f) => ({ ...f, daily: f.daily.length ? SAMPLE_DAILY : [] })) : loadedFeatures;
  const spend =
    loading && loadedSpend ? { ...loadedSpend, daily: Object.fromEntries(features.map((f) => [f.id, SAMPLE_DAILY])) } : loadedSpend;
  const tabs: [string, string][] = [...(plan.metered ? ([["spend", "Spend"]] as [string, string][]) : []), ...features.map((f) => [f.id, f.tab] as [string, string])];
  const tightest = [...features].filter((f) => f.granted && f.resets).sort((a, b) => b.used / (b.granted || 1) - a.used / (a.granted || 1))[0];
  const [picked, setPicked] = useState<string | null>(null);
  const tab = picked && tabs.some(([k]) => k === picked) ? picked : plan.metered ? "spend" : (tightest?.id ?? tabs[0]?.[0] ?? "spend");
  const totalCost = features.reduce((a, f) => a + f.cost, 0);

  const acts = (
    <>
      <a className="btn" href={pricingUrl} target="_blank" rel="noreferrer">
        <I n="ext" />
        Compare plans
      </a>
      {plan.metered && canBill && (
        <Btn icon="ext" loading={portalPending} onClick={onPortal}>
          Manage subscription
        </Btn>
      )}
    </>
  );

  if (error)
    return (
      <SettingsPage title="Billing" acts={acts}>
        <div className="tray nohead">
          <div className="tb">
            <div className="empty ws-err">
              <span>{error}</span>
              {onRetry && (
                <Btn v="sm" onClick={onRetry}>
                  Try again
                </Btn>
              )}
            </div>
          </div>
        </div>
      </SettingsPage>
    );

  // ---- the chart
  const n = period?.labels.length ?? 0;
  const t = period ? period.today : -1;
  const pad = (v: number[]) => Array.from({ length: n }, (_, i) => (i <= t ? (v[i] ?? 0) : 0));
  const ahead = (avg: number) => Array.from({ length: n }, (_, i) => (i > t ? avg : 0));
  let series: { c: string; hc?: string; v: number[] }[] = [];
  let head: React.ReactNode = null;
  let sub: React.ReactNode = null;
  let legend: React.ReactNode = null;
  let fmtAxis: (v: number) => string = (v) => String(v);
  // A feature with no daily history (storage) gets its current figure, never invented bars.
  const current = tab !== "spend" ? features.find((x) => x.id === tab && !x.daily.length) : undefined;
  if (period) {
    if (tab === "spend" && spend) {
      const per = features.map((f) => pad(spend.daily[f.id] ?? []));
      const avg = spend.used / Math.max(1, t + 1);
      series = [...features.map((f, j) => ({ c: COLORS[f.id]?.[0] ?? "#999", hc: COLORS[f.id]?.[1], v: per[j] })), { c: HATCH, v: ahead(avg) }];
      fmtAxis = (v) => `$${v.toFixed(v < 10 ? 2 : 0)}`;
      head = usd(spend.used);
      sub = `so far${spend.projected != null ? ` · projected ${usd(spend.projected)} by ${period.end}${spend.projected < spend.minimum ? `, under the $${spend.minimum} minimum` : ""}` : ""}`;
      legend = features.map((f) => (
        <span key={f.id}>
          <i className="sw" style={{ background: COLORS[f.id]?.[0] }} />
          {f.label} <span className="f num">{usd(f.cost)}</span>
        </span>
      ));
    } else {
      const f = features.find((x) => x.id === tab);
      if (f) {
        const d = pad(f.daily);
        const sofar = d.slice(0, t + 1);
        const avg = f.paused ? 0 : f.resets ? sofar.reduce((a, b) => a + b, 0) / Math.max(1, sofar.length) : (sofar[sofar.length - 1] ?? f.used);
        series = [{ c: COLORS[f.id]?.[0] ?? "#999", hc: COLORS[f.id]?.[1], v: d }, { c: HATCH, v: ahead(avg) }];
        fmtAxis = f.format;
        const left = f.granted ? Math.max(0, 100 - Math.round((f.used / f.granted) * 100)) : 0;
        head = (
          <>
            {f.format(f.used)}
            {f.granted != null && (
              <span className="q" style={{ fontSize: 12, fontWeight: 400 }}>
                {" "}
                of {f.format(f.granted)}
              </span>
            )}
          </>
        );
        sub =
          f.granted != null
            ? `included${f.resets ? " this month" : ""} · ${f.paused ? `limit reached${f.pausedSince ? ` on ${f.pausedSince}` : ""}, stopped until ${period.end}` : f.pausesAround ? `pauses around ${f.pausesAround} at this pace` : `${left}% left`}`
            : f.resets
              ? `this period · ${usd(f.cost)} so far`
              : `stored today · ${usd(f.cost)} so far`;
        if (f.paused)
          legend = (
            <span>
              <i className="sw" style={{ background: "var(--red)" }} />
              Stopped at the limit{f.pausedSince ? ` since ${f.pausedSince}` : ""}
            </span>
          );
      }
    }
  }
  const max = Math.max(0, ...Array.from({ length: n }, (_, i) => series.reduce((a, s) => a + (s.v[i] ?? 0), 0)));
  const ax = axis(max || 1, fmtAxis);
  const empty = series.length > 0 && series.slice(0, -1).every((s) => s.v.every((x) => !x));
  const xLabels = period ? pickLabels(period, vp === "mobile" ? 3 : 6) : [];

  // ---- the plan card
  const freeCell = (f: BillFeature) => {
    const v = f.granted ? Math.min(100, Math.round((f.used / f.granted) * 100)) : 0;
    const col = v >= 100 ? "var(--red)" : v >= 80 ? "var(--amber)" : "var(--acc)";
    return (
      <div key={f.id} className="stat">
        <div className="k">
          {f.label}
          <span className="f num">{v}%</span>
        </div>
        <div className="v" style={{ fontSize: 14 }}>
          {f.format(f.used)} <small>of {f.granted != null ? f.format(f.granted) : "-"}</small>
        </div>
        <div className="s">
          <Meter p={Math.max(v, f.used ? 2 : 0)} color={col} />
          <div style={{ marginTop: 8, color: v >= 100 ? "var(--red)" : undefined }}>
            {v >= 100 ? "Limit reached, stopped" : f.resets ? `Resets ${period?.end ?? "monthly"}` : "Held, does not reset"}
          </div>
        </div>
      </div>
    );
  };

  const planCard = (
    <Skeleton loading={loading} id="billing-plan" label="Loading your plan">
    <div className="card">
      <div className="hd ws-planhd">
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <b style={{ fontSize: 14, fontWeight: 600 }}>{plan.name}</b>
            <span className="tag blue">Current plan</span>
          </div>
          <div className="q" style={{ marginTop: 4 }}>
            {plan.desc}
          </div>
        </div>
        <div className="ws-planacts">
          {plan.aside && <span className="q">{plan.aside}</span>}
          {!plan.metered && canBill && onUpgrade && !callout?.action && (
            <Btn v="pri" onClick={onUpgrade}>
              Enable pay as you go
            </Btn>
          )}
        </div>
      </div>
      <div className="stats" style={{ borderTop: "1px solid var(--line2)" }}>
        {plan.metered && spend
            ? [
                <div key="u" className="stat">
                  <div className="k">Usage so far</div>
                  <div className="v">{usd(spend.used)}</div>
                  <div className="s">
                    <Meter p={(spend.used / (spend.included || 1)) * 100} color={spend.used >= spend.included ? "var(--acc)" : "var(--green)"} />
                    <div style={{ marginTop: 8 }}>
                      {spend.used >= spend.included
                        ? `${usd(spend.used - spend.included)} past the included $${spend.included}`
                        : `${usd(spend.included - spend.used)} of the included $${spend.included} left`}
                    </div>
                  </div>
                </div>,
                <div key="i" className="stat">
                  <div className="k">Included</div>
                  <div className="v">{usd(spend.included)}</div>
                  <div className="s">{spend.includedUsedOn ? `Used up on ${spend.includedUsedOn}` : "Covers all your usage so far"}</div>
                </div>,
                <div key="p" className="stat">
                  <div className="k">Projected bill</div>
                  <div className="v">{spend.bill != null ? usd(spend.bill) : "-"}</div>
                  <div className="s">
                    {spend.bill == null
                      ? "After a couple of days of usage"
                      : spend.bill <= spend.minimum
                        ? "The minimum"
                        : `${usd(spend.bill - spend.minimum)} past the minimum`}
                  </div>
                </div>,
                <div key="c" className="stat">
                  <div className="k">Payment method</div>
                  <div className="v" style={{ fontSize: 14 }}>
                    {!payment || payment.loading ? <Sk w={90} h={14} /> : payment.text ?? (canBill ? "None" : "-")}
                  </div>
                  <div className="s" style={payment?.missing ? { color: "var(--amber-ink)" } : undefined}>
                    {!canBill ? "Managed by the account owner" : payment?.missing ? "Add a card before the next invoice" : (payment?.note ?? "")}
                  </div>
                </div>,
              ]
            : features.map(freeCell)}
      </div>
    </div>
    </Skeleton>
  );

  // ---- the feature table
  const sw = (f: BillFeature) => (
    <>
      <i className="ws-sq" style={{ background: COLORS[f.id]?.[0], width: 10, height: 10 }} />
      <span className="trunc">{f.label}</span>
    </>
  );
  const featTable = plan.metered ? (
    <Table
      cols={[
        { h: "Feature", w: "minmax(0,1.6fr)", cell: sw },
        { h: "Usage", w: "minmax(0,1fr)", r: true, cell: (f) => <span className="q num">{f.format(f.used)}</span> },
        { h: "Cost", w: "80px", r: true, cell: (f) => <span className="num">{usd(f.cost)}</span> },
      ]}
      rows={loading ? undefined : features}
      loading={loading}
      sample={features}
      id="billing-features"
      label="Loading usage"
      rowKey={(f) => f.id}
      onRow={(f) => setPicked(f.id)}
      foot={
        spend && (
          <div className="ws-billfoot">
            <div>
              <span>Included usage</span>
              <span className="num">−{usd(Math.min(spend.included, totalCost))}</span>
            </div>
            <div>
              <span>Plan minimum</span>
              <span className="num">{usd(spend.minimum)}</span>
            </div>
            <div className="strong">
              <b>Total so far</b>
              <span className="num">{usd(Math.max(spend.minimum, spend.minimum + Math.max(0, spend.used - spend.included)))}</span>
            </div>
          </div>
        )
      }
      mobile={{
        icon: (f) => <i className="ws-sq" style={{ background: COLORS[f.id]?.[0], width: 10, height: 10 }} />,
        primary: (f) => f.label,
        sub: [(f) => f.format(f.used)],
        tr: (f) => <span className="num">{usd(f.cost)}</span>,
      }}
    />
  ) : (
    <Table
      cols={[
        { h: "Feature", w: "minmax(0,1.5fr)", cell: sw },
        {
          h: "Used",
          w: "minmax(0,1fr)",
          r: true,
          cell: (f) => (
            <span className="num" style={f.paused ? { color: "var(--red)" } : undefined}>
              {f.format(f.used)}
            </span>
          ),
        },
        { h: "Included", w: "minmax(0,1fr)", r: true, cell: (f) => <span className="q num">{f.granted != null ? f.format(f.granted) : "-"}</span> },
        { h: "On pay as you go", w: "minmax(0,1.1fr)", r: true, cell: (f) => <span className="q num">{usd(f.cost)}</span> },
      ]}
      rows={loading ? undefined : features}
      loading={loading}
      sample={features}
      id="billing-limits"
      label="Loading usage"
      rowKey={(f) => f.id}
      onRow={(f) => setPicked(f.id)}
      foot={
        <div className="ws-billfoot">
          <div>
            <span>Same usage on pay as you go</span>
            <span className="num">
              {usd(totalCost)}
              {totalCost <= paygIncluded ? `, inside the included $${paygIncluded}` : ""}
            </span>
          </div>
          {paygEstimate > totalCost && (
            <div>
              <span>At this pace, for the month</span>
              <span className="num">{usd(paygEstimate)}</span>
            </div>
          )}
        </div>
      }
      mobile={{
        icon: (f) => <i className="ws-sq" style={{ background: COLORS[f.id]?.[0], width: 10, height: 10 }} />,
        primary: (f) => f.label,
        sub: [(f) => (f.granted != null ? `of ${f.format(f.granted)}` : null)],
        tr: (f) => <span className="num">{f.format(f.used)}</span>,
        trs: (f) => `${usd(f.cost)} on PAYG`,
      }}
    />
  );

  return (
    <SettingsPage title="Billing" acts={acts}>
      {callout && (
        <div className={cx("callout ws-billcallout", callout.tone === "danger" && "ws-bad")} role={callout.tone === "danger" ? "alert" : undefined}>
          <I n="alert" />
          <div>
            <b>{callout.title}</b>
            <div className="q" style={{ fontSize: 12 }}>
              {callout.text}
            </div>
          </div>
          {callout.action && (
            <span style={{ marginLeft: "auto", flex: "none" }}>
              <Btn v={callout.action.pri ? "sm pri" : "sm"} loading={callout.action.busy} onClick={callout.action.onClick}>
                {callout.action.label}
              </Btn>
            </span>
          )}
        </div>
      )}
      {planCard}
      <Sec
        title="Usage"
        meta={period ? `${period.start} to ${period.end}` : undefined}
        acts={tabs.length > 0 && <Seg options={tabs} value={tab} onChange={setPicked} label="Usage" className="ws-billseg" />}
      />
      <Skeleton loading={loading} id="billing-chart" label="Loading usage">
      <div className="tray nohead">
        <div className="tb" style={{ padding: "16px 18px 12px" }}>
          {!period ? (
            <div className="empty">The chart appears once this period has a day of usage.</div>
          ) : (
            <>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
                <span className="num" style={{ fontSize: 15, fontWeight: 500, letterSpacing: "-.02em" }}>
                  {head}
                </span>
                <span className="q" style={{ fontSize: 12 }}>
                  {sub}
                </span>
              </div>
              {current ? (
                <>
                  {current.granted != null && (
                    <Meter p={Math.max((current.used / (current.granted || 1)) * 100, current.used ? 2 : 0)} color={COLORS[current.id]?.[1]} />
                  )}
                  <div className="q" style={{ fontSize: 12, marginTop: 10 }}>
                    {current.label} is what your buckets hold right now. There is no day by day history for it.
                  </div>
                </>
              ) : (
              <>
              <div className="legend" style={{ margin: "0 0 14px", flexWrap: "wrap" }}>
                {legend}
                <span>
                  <i className="sw" style={{ background: HATCH, outline: "1px solid var(--line)" }} />
                  Projected
                </span>
              </div>
              <BarChart
                key={tab}
                series={series}
                ymax={ax.ymax}
                yt={ax.yt}
                x={xLabels}
                h={170}
                hi={t}
                gap={vp === "mobile" ? 2 : 4}
                label={`${tabs.find(([k]) => k === tab)?.[1] ?? ""} by day`}
                titles={period.labels.map((l, i) => `${l}: ${fmtAxis(series.slice(0, -1).reduce((a, s) => a + (s.v[i] ?? 0), 0))}${i > t ? " (projected)" : ""}`)}
                empty={empty ? "Nothing yet this period" : undefined}
              />
              </>
              )}
            </>
          )}
        </div>
      </div>
      </Skeleton>
      <Sec title={plan.metered ? "By feature" : "Your limits"} />
      {featTable}
      <Sec title="Invoices" />
      <div className="tray nohead">
        <div className="tb ws-invoices">
          {plan.metered ? (
            <>
              <span className="q">Invoices, receipts and billing details are in Stripe.</span>
              {canBill && (
                <Btn icon="ext" loading={portalPending} onClick={onPortal} style={{ marginLeft: "auto" }}>
                  View invoices
                </Btn>
              )}
            </>
          ) : (
            <div className="empty" style={{ flex: 1 }}>
              No invoices on the Free plan.
            </div>
          )}
        </div>
      </div>
    </SettingsPage>
  );
}

/** About `count` labels spread over the period, today's marked. */
function pickLabels(p: BillPeriod, count: number): string[] {
  const n = p.labels.length;
  if (n <= count) return p.labels;
  const idx = Array.from({ length: count }, (_, k) => Math.round((k * (n - 1)) / (count - 1)));
  // Swap the closest one for today.
  let near = 0;
  idx.forEach((v, k) => {
    if (Math.abs(v - p.today) < Math.abs(idx[near] - p.today)) near = k;
  });
  idx[near] = p.today;
  return idx.map((i) => (i === p.today ? `${p.labels[i]} · today` : p.labels[i]));
}
