// What happens once per new account: when better-auth creates the user
// (auth-instance.ts's user.create hook), or, for an account a coding agent
// opened, when a person claims it (agent-provision.ts).

import { ADMIN_ORIGIN } from "../config.js";
import { captureEvent, signupAttribution } from "./analytics.js";
import { identifyContact } from "./loops.js";
import { notify } from "./push.js";

export async function announceNewAccount(
  created: { id: string; email: string; name: string; createdAt: Date },
  headers: Headers | null | undefined,
): Promise<void> {
  // One Telegram ping per new account, self-serve or admin-created, with a
  // link to its admin page. notify() swallows every failure, so a dead bot
  // can never cost a signup.
  await notify(
    "New Openinary Cloud account",
    `${created.email} (${created.name})`,
    ADMIN_ORIGIN ? `${ADMIN_ORIGIN}/users/${created.id}` : undefined,
  );
  // Funnel step "account created". Same user id the web app passes
  // to posthog.identify(), so the person's anonymous marketing-site
  // events merge into this one.
  //
  // Where they came from rides in on the request's own PostHog
  // cookie (see signupAttribution) - except when the admin panel
  // opens a waitlist account, because rpc/admin.ts hands
  // auth.api.createUser the *admin's* headers and every account
  // opened that way would otherwise be attributed to whatever
  // referred the admin.
  const attribution =
    ADMIN_ORIGIN && headers?.get("origin") === ADMIN_ORIGIN
      ? {}
      : signupAttribution(headers?.get("cookie"));
  await captureEvent("cloud_account_created", created.id, {
    email: created.email,
    $set: { email: created.email, name: created.name },
    ...attribution,
  });
  // Creating the Loops contact *is* the signup sequence's trigger, so
  // this is the one lifecycle call that can't wait for the daily sync
  // in lib/loops.ts: an introduction email that lands a day late is a
  // different email. Everything it needs is on `created`, so it costs
  // one request and no reads. Swallows its own failures.
  await identifyContact(created, {
    plan: "free",
    bucketCount: 0,
    apiKeyCount: 0,
    storageMb: 0,
    transformCount: 0,
    usagePercent: 0,
    lastActiveAt: created.createdAt.toISOString(),
  });
}
