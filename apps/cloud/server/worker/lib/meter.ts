// Reads of an account's UsageMeter instance (worker/usage-meter.ts) that the
// dashboard and the admin panel share, so both show the same numbers. Every
// read degrades to the answer the page had before the meter existed: an
// unreachable meter must not take a settings dialog down with it.

import type { UsageSummary } from "./billing.js";
import { type DeliveryEvent, MAX_EVENTS } from "./delivery-log.js";
import type { Bindings } from "../bindings.js";

export function meterFor<Stub>(
  namespace: { idFromName(name: string): unknown; get(id: unknown): Stub },
  userId: string,
): Stub {
  return namespace.get(namespace.idFromName(userId));
}

/**
 * A read a page can live without: logged, and answered with `fallback`. Also
 * what the admin fiche uses for every upstream it shows (rpc/admin.ts).
 */
export function degrade<T>(promise: Promise<T>, fallback: T, what: string): Promise<T> {
  return promise.catch((error) => {
    console.error("%s", `Failed to ${what}`, error);
    return fallback;
  });
}

export function readDeliveries(env: Bindings, userId: string): Promise<DeliveryEvent[]> {
  return degrade(
    meterFor(env.USAGE_METER, userId)
      .recent()
      // Newest first: the tab is a feed, and the meter stores append order.
      .then(({ events }) => events.slice(-MAX_EVENTS).reverse()),
    [],
    `read delivery log for ${userId}`,
  );
}

export function pendingCdnRequests(env: Bindings, userId: string): Promise<number> {
  return degrade(
    meterFor(env.USAGE_METER, userId).pending(),
    0,
    `read pending usage for ${userId}`,
  );
}

/**
 * CDN hits reach Autumn on a one-minute timer, so the balance alone always
 * trails live traffic. Folding in the meter's unflushed count makes the number
 * the customer reads match the traffic they just caused, without shortening
 * the flush window that keeps delivery cheap.
 */
export function withPendingCdn(summary: UsageSummary, pending: number): UsageSummary {
  if (pending <= 0) return summary;
  const cdn = summary.features.cdn_requests;
  return {
    ...summary,
    features: {
      ...summary.features,
      cdn_requests: {
        ...cdn,
        used: cdn.used + pending,
        remaining: cdn.unlimited
          ? cdn.remaining
          : Math.max(0, cdn.remaining - pending),
      },
    },
  };
}

/** False leaves the step unticked, which is what it looked like before the upload happened. */
export function apiUploadSeen(env: Bindings, userId: string): Promise<boolean> {
  return degrade(
    meterFor(env.USAGE_METER, userId).apiUploadSeen(),
    false,
    `read onboarding state for ${userId}`,
  );
}

/** True: an unreachable meter must not lock anyone out of their dashboard behind the questionnaire. */
export function readOnboarded(env: Bindings, userId: string): Promise<boolean> {
  return degrade(
    meterFor(env.USAGE_METER, userId).onboarded(),
    true,
    `read onboarded flag for ${userId}`,
  );
}
