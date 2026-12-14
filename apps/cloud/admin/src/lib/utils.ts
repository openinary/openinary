const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"];

export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    BYTE_UNITS.length - 1,
  );
  const value = bytes / 1024 ** exponent;
  return `${value.toFixed(exponent === 0 ? 0 : 1)} ${BYTE_UNITS[exponent]}`;
}

// Timestamps arrive in every shape the four upstreams use: ISO strings from
// D1 rows, epoch ms from Autumn and the delivery log, and Date objects
// wherever oRPC's serializer preserved one.
export function formatDate(value: string | number | Date | null): string {
  if (value === null) return "-";
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** "now", "12 min", "5 h", "3 d", then the date: how long since, at a glance. */
export function formatAgo(value: string | null): string {
  if (!value) return "-";
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h`;
  if (minutes < 30 * 24 * 60) return `${Math.round(minutes / 1440)} d`;
  return new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });
}

/** Autumn reports money in cents. */
export function formatMoney(total: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(total / 100);
}

/**
 * An account a coding agent opened that nobody has claimed yet, and when the
 * server deletes it. Mirrors apps/cloud/server/worker/lib/agent-account.ts.
 */
export function unclaimedAgent(email: string, createdAt: string | Date): Date | null {
  if (!email.endsWith("@agents.openinary.invalid")) return null;
  return new Date(new Date(createdAt).getTime() + 7 * 24 * 60 * 60 * 1000);
}
