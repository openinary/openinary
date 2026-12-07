"use client";

/**
 * The prototype's upgradeModal(): Free to pay as you go. The offer, then
 * "Redirecting…" while the app opens Stripe. `usage` draws the meter that
 * ran out (the minibars), when one did.
 */
import { Modal } from "../../overlays";
import { Btn, I } from "../../primitives";

export type UpgradeUsage = {
  label: string;
  used: number;
  limit: number;
  /** One bar per day, oldest first. */
  bars: number[];
  from: string;
  to: string;
};

/** The paid plan's limits, from the caller's plan data: no figure is typed here. */
export type UpgradePlan = { buckets: number; seats: number };

const planPerks = ({ buckets, seats }: UpgradePlan): [string, string][] => [
  ["db", `Up to ${buckets} buckets, your own S3 too`],
  ["users", `${seats} seats`],
];

export function UpgradeModal({
  open,
  onOpenChange,
  title = "Enable pay as you go",
  desc,
  usage,
  mark,
  minimumUsd = 5,
  plan,
  pending,
  onContinue,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  desc?: React.ReactNode;
  usage?: UpgradeUsage | null;
  /** The Openinary mark, in the header tile. */
  mark?: React.ReactNode;
  minimumUsd?: number;
  plan: UpgradePlan;
  pending: boolean;
  onContinue: () => void;
}) {
  const max = usage ? Math.max(1, ...usage.bars) : 1;
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !pending && onOpenChange(o)}
      width={440}
      title={title}
      desc={desc}
      icon={mark ? <span className="ficon ws-upmark">{mark}</span> : undefined}
      foot={
        <>
          <span className="f" style={{ fontSize: 11.5, marginRight: "auto" }}>
            Cancel anytime.
          </span>
          <Btn v="pri" loading={pending} onClick={onContinue}>
            {pending ? "Redirecting…" : "Continue to payment"}
          </Btn>
        </>
      }
    >
      {usage && (
        <div className="tray nohead">
          <div className="tb" style={{ padding: "12px 14px" }}>
            <div style={{ display: "flex", alignItems: "center", fontSize: 12 }}>
              <span className="q">{usage.label}</span>
              <span className="num" style={{ marginLeft: "auto", color: usage.used >= usage.limit ? "var(--red)" : undefined }}>
                {usage.used.toLocaleString("en-US")} / {usage.limit.toLocaleString("en-US")}
              </span>
            </div>
            <div className="minibars" aria-hidden>
              {usage.bars.map((v, i) => (
                <i
                  key={i}
                  className="ws-bar"
                  style={{
                    height: v ? `${Math.max(6, (v / max) * 86)}px` : 3,
                    background: v ? "var(--acc)" : "var(--red)",
                    opacity: v ? 1 : 0.55,
                    ["--i" as string]: i,
                  }}
                />
              ))}
            </div>
            <div className="f" style={{ display: "flex", fontSize: 11 }}>
              <span>{usage.from}</span>
              <span style={{ marginLeft: "auto" }}>{usage.to}</span>
            </div>
          </div>
        </div>
      )}
      <div className="perks">
        {[["zap", "Never blocked at a limit"], ...planPerks(plan)].map(([i, t]) => (
          <div key={t}>
            <I n={i} s="s" />
            <span>
              <b>{t}</b>
            </span>
          </div>
        ))}
      </div>
      <div className="price">
        <div>
          <span className="num" style={{ fontSize: 20, fontWeight: 600 }}>
            ${minimumUsd}
          </span>
          <span className="q"> / month minimum</span>
          <div className="f" style={{ fontSize: 12 }}>
            ${minimumUsd} of usage included
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** After Stripe sends the customer back: what changed. */
export function UpgradeDone({
  open,
  onOpenChange,
  firstInvoice,
  plan,
  onBilling,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  firstInvoice?: string | null;
  plan: UpgradePlan;
  onBilling?: () => void;
}) {
  const perks: [string, string][] = [
    ["image", "Image transformations are back on"],
    ...planPerks(plan),
    ...(firstInvoice ? ([["receipt", `First invoice on ${firstInvoice}`]] as [string, string][]) : []),
  ];
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      width={420}
      title="You're on Pay as you go"
      icon={
        <span className="okmark">
          <I n="check" />
        </span>
      }
      foot={
        <>
          {onBilling && (
            <Btn style={{ marginRight: "auto" }} onClick={onBilling}>
              See billing
            </Btn>
          )}
          <Btn v="pri" onClick={() => onOpenChange(false)}>
            Done
          </Btn>
        </>
      }
    >
      <div className="perks">
        {perks.map(([i, t]) => (
          <div key={t}>
            <I n={i} s="s" />
            <span>
              <b>{t}</b>
            </span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
