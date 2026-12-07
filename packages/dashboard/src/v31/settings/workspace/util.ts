// Formatting shared by the workspace settings screens (Buckets, Activity, API keys, Billing, Instance).

export function fmtBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "-";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB", "PB"];
  let v = bytes / 1024;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${v >= 100 || u === 0 ? Math.round(v) : v.toFixed(1)} ${units[u]}`;
}

/** 1,284 / 70.8K / 1.31M, as the prototype writes counts. */
export function fmtCount(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}K`;
  return Math.round(n).toLocaleString("en-US");
}

const rtf = () => new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "2 min ago", "3 hours ago", "Yesterday", "12 Nov". */
export function ago(time: string | number | Date | null | undefined): string {
  if (time == null) return "Never";
  const t = new Date(time).getTime();
  if (!Number.isFinite(t)) return "-";
  const minutes = Math.round((Date.now() - t) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return rtf().format(-Math.round(minutes / 60), "hour");
  if (minutes < 2880) return "Yesterday";
  return shortDate(t);
}

/** "12 Nov", or "12 Nov 2025" outside the current year. */
export function shortDate(time: string | number | Date): string {
  const d = new Date(time);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/** "Jul 3, 2026". */
export const longDate = (time: string | number | Date) =>
  new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** HH:MM:SS in UTC, the logs' time column. */
export const utcTime = (t: number) => new Date(t).toISOString().slice(11, 19);

/** Writes `text` to the clipboard; false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** One CSV cell, quoted when it must be (RFC 4180). */
const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Builds a CSV from a header row and rows, and has the browser save it. */
export function downloadCsv(filename: string, header: string[], rows: unknown[][]): void {
  const text = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([`﻿${text}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const csvStamp = () => new Date().toISOString().slice(0, 10);

/** The environment palette, shared by Cloud and self-hosted: a name per colour, as stored. */
export const ENV_COLORS: Record<string, { dot: string; tag: string }> = {
  blue: { dot: "#3b82f6", tag: "blue" },
  green: { dot: "#16a34a", tag: "green" },
  amber: { dot: "#f59e0b", tag: "amber" },
  red: { dot: "#ef4444", tag: "red" },
  violet: { dot: "#a78bfa", tag: "violet" },
  pink: { dot: "#f472b6", tag: "pink" },
  cyan: { dot: "#22d3ee", tag: "cyan" },
  grey: { dot: "#b4b4ae", tag: "grey" },
};
export const ENV_COLOR_NAMES = Object.keys(ENV_COLORS);
export const envDot = (color: string | null | undefined) => (color ? (ENV_COLORS[color]?.dot ?? color) : undefined);
export const envTag = (color: string | null | undefined) => (color ? (ENV_COLORS[color]?.tag ?? "grey") : "grey");
