"use client";

import { useEffect, useRef, useState } from "react";

import { AGENT_LOGOS } from "@/components/site/agent-logos";
import { Photo } from "@/components/site/solution-shots";
import { requests, type Request, type RequestId } from "@/lib/agent-script";
import { cn } from "@/lib/utils";
import { useDemo } from "./demo/live";

/** Claude Code's own orange. */
const CLAUDE = "#d97757";
const claudePath = AGENT_LOGOS.find((l) => l.name === "Claude Code")!.path;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type Turn = { id: RequestId; state: "asking" | "working" | "done" | "kept"; shown: number };

/**
 * A Claude Code session with Openinary connected. It is guided: the visitor
 * picks the next request from the list, the way Claude Code offers choices,
 * and sees it happen in the dashboard when there is one beside it.
 */
export function AgentWindow({
  offer,
  opening,
  preview,
  className,
}: {
  /** The requests on offer, in order. */
  offer: RequestId[];
  /** The one that plays by itself the first time the window is seen. */
  opening?: RequestId;
  /** Show the resulting picture in the terminal, where no dashboard does. */
  preview?: boolean;
  className?: string;
}) {
  const demo = useDemo();
  const [turns, setTurns] = useState<Turn[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const last = turns.at(-1);
  const busy = last?.state === "working";
  const left = offer.filter((id) => !turns.some((t) => t.id === id));

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach(clearTimeout);
  }, []);
  // Only the log scrolls: the page stays where the reader put it.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: reduced() ? "auto" : "smooth" });
  }, [turns]);

  const patch = (change: Partial<Turn>) => setTurns((all) => all.map((t, i) => (i === all.length - 1 ? { ...t, ...change } : t)));

  function work(id: RequestId) {
    const r: Request = requests[id];
    const beat = reduced() ? 0 : 420;
    patch({ state: "working" });
    r.calls.forEach((_, i) => timers.current.push(setTimeout(() => patch({ shown: i + 1 }), beat * (i + 2))));
    timers.current.push(
      setTimeout(
        () => {
          patch({ state: "done" });
          demo?.run(r.steps);
        },
        beat * (r.calls.length + 2),
      ),
    );
  }
  function pick(id: RequestId) {
    setTurns((all) => [...all, { id, state: "asking", shown: 0 }]);
    if (!("confirm" in requests[id])) work(id);
  }
  function restart() {
    setTurns([]);
    demo?.reset();
  }

  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });
  useEffect(() => {
    if (!opening || !root.current) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        seen.disconnect();
        timers.current.push(setTimeout(() => !demo?.taken.current && pickRef.current(opening), reduced() ? 0 : 1600));
      },
      { threshold: 0.3 },
    );
    seen.observe(root.current);
    return () => seen.disconnect();
  }, [opening, demo]);

  const asking = last?.state === "asking" ? (requests[last.id] as Request) : null;
  const choices: { label: string; act: RequestId | "yes" | "no" | "restart" }[] = asking
    ? [
        { label: "Yes, delete it", act: "yes" },
        { label: "No, keep it", act: "no" },
      ]
    : left.length
      ? left.slice(0, 3).map((id) => ({ label: requests[id].ask, act: id }))
      : [{ label: "Start over", act: "restart" }];
  function choose(act: (typeof choices)[number]["act"]) {
    if (act === "yes") work(last!.id);
    else if (act === "no") patch({ state: "kept" });
    else if (act === "restart") restart();
    else pick(act);
  }

  return (
    <div
      ref={root}
      className={cn(
        "dark flex flex-col overflow-hidden rounded-[14px] bg-[#111111] font-mono text-[12px] leading-[18px] text-ink-11 shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.12),0_24px_60px_-28px_rgb(0_0_0/0.6)]",
        className,
      )}
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b-[0.5px] border-white/10 px-3.5">
        <span aria-hidden className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2 rounded-full bg-white/12" />
          ))}
        </span>
        <span className="mx-auto flex items-center gap-1.5 text-[11.5px] text-ink-12">
          <svg viewBox="0 0 24 24" aria-hidden className="size-3.5" fill={CLAUDE}>
            <path d={claudePath} />
          </svg>
          Claude Code
        </span>
        <span aria-hidden className="w-9" />
      </div>

      <div ref={log} role="log" aria-label="Claude Code session" tabIndex={0} data-lenis-prevent={turns.length > 1 ? "" : undefined} className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3.5 outline-none [scrollbar-width:thin]">
        <div className="flex items-center gap-3.5">
          <Clawd />
          <p>
            <span className="font-semibold text-ink-12">Claude Code</span>
            <br />
            <span className="text-ink-10">
              <span className="text-ok">✔</span> openinary · 8 tools
              <br />
              ~/acme-shop
            </span>
          </p>
        </div>
        {turns.map((t) => (
          <TurnView key={t.id} turn={t} preview={preview} />
        ))}
      </div>

      <div className="shrink-0 px-2.5 pb-2.5">
        <div className={cn("rounded-[8px] border border-white/14 p-1.5 transition-opacity duration-150", busy && "opacity-45")}>
          <p className={cn("px-2 pt-1 pb-1.5", asking ? "text-ink-12" : "text-ink-10")}>{asking ? asking.confirm : left.length ? "What should Claude do next?" : "That's the tour."}</p>
          <ul className="group/list">
            {choices.map((c, i) => (
              <li key={c.label}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => choose(c.act)}
                  className={cn(
                    "group flex w-full cursor-pointer items-baseline gap-2 rounded-[5px] px-2 py-1 text-left text-ink-11 outline-none transition-colors duration-100 hover:bg-white/[0.07] hover:text-ink-12 focus-visible:bg-white/[0.07] focus-visible:text-ink-12 focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-default max-sm:py-2",
                    i === 0 && "text-ink-12 group-hover/list:[&:not(:hover)]:text-ink-11",
                  )}
                >
                  <span aria-hidden style={{ color: CLAUDE }} className={cn("w-2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100", i === 0 && "opacity-100 group-hover/list:[&:not(:hover)]:opacity-0 group-hover:!opacity-100")}>
                    ❯
                  </span>
                  <span>
                    <span className="text-ink-10">{i + 1}. </span>
                    {c.label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function TurnView({ turn, preview }: { turn: Turn; preview?: boolean }) {
  const r: Request = requests[turn.id];
  const done = turn.state === "done";
  return (
    <div className="mt-4">
      <p className="rounded-[4px] bg-white/[0.07] px-2 py-0.5 text-ink-12">
        <span className="text-ink-10">❯ </span>
        {r.ask}
      </p>
      {r.calls.slice(0, turn.shown).map((c, i) => (
        <div key={i} className="mt-2.5 break-words">
          <p>
            <span className={done || i < turn.shown - 1 ? "text-ok" : "text-ink-12"}>⏺ </span>
            <span className="text-ink-12">openinary - {c.tool}</span> <span className="text-ink-10">(MCP)({c.args})</span>
          </p>
          <p className="pl-[2ch] text-ink-10">⎿ {c.out}</p>
        </div>
      ))}
      {turn.state === "working" ? (
        <p className="mt-2.5" style={{ color: CLAUDE }}>
          <span className="ill-pulse inline-block">✻</span> {r.doing}…
        </p>
      ) : null}
      {turn.state === "kept" ? <p className="mt-2.5">⏺ Kept. Nothing was deleted.</p> : null}
      {done ? (
        <div className="mt-2.5">
          <p className="text-ink-12">
            <span>⏺ </span>
            {r.say}
          </p>
          {preview && r.shot ? <Photo src={r.shot.src} className={cn("mt-2.5 ml-[2ch] rounded-[6px] bg-white", r.shot.box)} /> : null}
          {r.url ? <p className="mt-1.5 pl-[2ch] break-all text-brand-300">{r.url}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/** The creature Claude Code opens on, from the same block characters its terminal prints. */
function Clawd() {
  const rows = ["...############...", "...##.######.##...", ".################.", "...############...", "....#.#....#.#...."];
  return (
    <svg viewBox="0 0 18 10" aria-hidden className="h-[38px] shrink-0" fill={CLAUDE} shapeRendering="crispEdges">
      {rows.flatMap((row, y) => [...row.matchAll(/#+/g)].map((m) => <rect key={`${y}-${m.index}`} x={m.index} y={y * 2} width={m[0].length} height={2} />))}
    </svg>
  );
}
