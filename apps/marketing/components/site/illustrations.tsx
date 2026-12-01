import { AGENT_LOGOS } from "@/components/site/agent-logos";
import { Mark } from "@/components/site/mark";
import { cn } from "@/lib/utils";

/**
 * Feature illustrations: one small piece of the product, centred on a flat
 * tile with room around it. Grey bars stand in for text that doesn't matter,
 * thin lines show how things connect, and one colour marks what the picture
 * is about. Every value is a plausible example, not real data.
 */

/* ----------------------------------------------------------- primitives -- */

const ring = "shadow-(--ill-shadow)";

function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("relative rounded-[10px] bg-panel", ring, className)}>{children}</div>;
}

function Node({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-panel text-ink-11", ring, className)}>
      {children}
    </div>
  );
}

const lineTone = {
  grey: "color-mix(in srgb, var(--ink-12) 14%, transparent)",
  blue: "var(--brand)",
  green: "var(--ok)",
  red: "var(--bad)",
  amber: "var(--warn)",
} as const;
type LineTone = keyof typeof lineTone;

/** The colour of the light that runs along a line: the line's own, brighter for grey. */
const flowTone = (tone: LineTone) => (tone === "grey" ? "rgb(255 255 255 / 0.55)" : lineTone[tone]);

/**
 * Curves joining a row of `tones.length` items to one point in the middle:
 * `in` from the row above down to the point, `out` from the point to the row below.
 */
function Branch({
  tones,
  dir = "in",
  w = 240,
  h = 40,
  flow,
}: {
  tones: LineTone[];
  dir?: "in" | "out";
  w?: number;
  h?: number;
  /** A light running along each line, in the direction things travel. */
  flow?: boolean;
}) {
  const n = tones.length;
  const cx = w / 2;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" aria-hidden className="block shrink-0 overflow-visible">
      {tones.map((tone, i) => {
        const x = ((i + 0.5) * w) / n;
        const d = dir === "in" ? `M${x} 0 C${x} ${h * 0.6} ${cx} ${h * 0.4} ${cx} ${h}` : `M${cx} 0 C${cx} ${h * 0.6} ${x} ${h * 0.4} ${x} ${h}`;
        return (
          <g key={i}>
            <path d={d} stroke={lineTone[tone]} strokeWidth="1" />
            {flow ? (
              <path
                d={d}
                stroke={flowTone(tone)}
                strokeWidth="1.25"
                className="ill-flow"
                style={{ animationDelay: `${i * -1.7}s` }}
              />
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/** A row of equal columns, so items sit where Branch's lines start or end. */
function Cols({ w = 240, children }: { w?: number; children: React.ReactNode }) {
  return (
    <div className="flex" style={{ width: w }}>
      {children}
    </div>
  );
}

function Col({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 justify-center">{children}</div>;
}

const mono = "font-mono text-[10.5px] leading-4";
const frame = "flex flex-col items-center";

/* --------------------------------------------------------- illustrations -- */

/** Claude, Cursor and Codex talking to Openinary over MCP. */
export function IllAgents() {
  return (
    <div className={frame}>
      <Cols w={210}>
        {/* Claude in the middle, on the lit line. */}
        {["Codex", "Claude Code", "Cursor"].map((name) => AGENT_LOGOS.find((l) => l.name === name)!).map((a) => (
          <Col key={a.name}>
            <Node>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-4">
                <path d={a.path} />
              </svg>
            </Node>
          </Col>
        ))}
      </Cols>
      <Branch tones={["grey", "blue", "grey"]} w={210} h={38} flow />
      <Card className="flex items-center gap-2 px-3 py-2">
        <Mark className="size-3.5 text-ink-12" />
        <span className="text-[11px] leading-none text-ink-12">Openinary MCP</span>
        <span className="ml-1 flex items-center gap-1 rounded-[4px] bg-ok-bg px-1 py-[3px] text-[9px] leading-none font-semibold text-ok">
          <span className="ill-pulse size-1 rounded-full bg-ok" />
          LIVE
        </span>
      </Card>
    </div>
  );
}

/** Self-hosting, from one command. */
export function IllTerminal() {
  return (
    <Card className="w-[236px] overflow-hidden">
      <div className="flex gap-1 px-3 pt-2.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 rounded-full bg-ink-12/15" />
        ))}
      </div>
      <div className={cn("flex flex-col gap-1 px-3 pt-2.5 pb-3", mono)}>
        <span className="text-ink-12">$ npx create-openinary</span>
        <span className="text-ink-10">
          <span className="text-ok">✓</span> secrets written
        </span>
        <span className="text-ink-10">
          <span className="text-ok">✓</span> container started
        </span>
        <span className="flex items-center gap-1.5 text-ink-10">
          <span className="text-brand-strong">→</span> localhost:3000
          <span className="ill-caret inline-block h-3 w-[6px] bg-ink-11" />
        </span>
      </div>
    </Card>
  );
}
