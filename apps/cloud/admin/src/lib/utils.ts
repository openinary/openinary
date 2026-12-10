import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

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
// Postgres rows, epoch ms from Autumn and the delivery log, and Date objects
// wherever oRPC's serializer preserved one.
export function formatDate(value: string | number | Date | null): string {
  if (value === null) return "—";
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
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
