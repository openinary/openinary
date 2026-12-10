// Arcjet email check for new email signups (Cloud only: self-hosted never has
// ARCJET_KEY). Arcjet has no Workers adapter, so this builds the core client by
// hand with its workerd transport, which is what the published adapters do.
// The SDK and its WASM are imported on first use, never at Worker startup
// (startup CPU limit, see the note at the top of auth.ts).

import { ARCJET_KEY } from "../config.js";

/**
 * LIVE: a flagged address gets the refusal below. DRY_RUN instead only records
 * what it would block, to watch a rule change before it refuses anyone.
 */
const MODE = "LIVE" as const;

const BASE_URL = "https://decide.arcjet.com";

// The built client, not the promise building it: a promise belongs to the
// request that created it and breaks every later request if that one ends
// first (#203). Two cold requests may each build one; the last one is kept.
let client: Awaited<ReturnType<typeof build>> | undefined;

async function build() {
  const [{ default: arcjet, validateEmail }, { createClient }, { createTransport }] =
    await Promise.all([
      import("arcjet"),
      import("@arcjet/protocol/client.js"),
      import("@arcjet/transport"),
    ]);
  return arcjet({
    key: ARCJET_KEY ?? "",
    rules: [validateEmail({ mode: MODE, deny: ["DISPOSABLE", "INVALID", "NO_MX_RECORDS"] })],
    client: createClient({
      transport: createTransport(BASE_URL),
      baseUrl: BASE_URL,
      timeout: 2000,
      sdkStack: "NODEJS",
      sdkVersion: "1.17.0",
    }),
    log: console,
  });
}

export type EmailVerdict = {
  /** Refuse the signup: only ever true in LIVE mode. */
  deny: boolean;
  /** What Arcjet found (DISPOSABLE, NO_MX_RECORDS, INVALID...), dry run included. */
  types: string[];
};

/** Reads the email rule's result. Pure, so the test needs no network. */
export function verdictOf(results: Array<{
  state: string;
  conclusion: string;
  reason: { type?: string; emailTypes?: string[] };
}>): EmailVerdict {
  const rule = results.find((r) => r.reason.type === "EMAIL");
  if (!rule || rule.conclusion !== "DENY") return { deny: false, types: [] };
  return { deny: rule.state !== "DRY_RUN", types: rule.reason.emailTypes ?? [] };
}

/**
 * Gmail delivers every dot and +tag variant of an address to one inbox, which
 * temp-mail services rent out (joneltmp+c7uw9@gmail.com). Returns the local
 * part Google delivers to and whether the address had a +tag, or null when the
 * address isn't Gmail.
 */
export function gmailBase(email: string): { local: string; tagged: boolean } | null {
  const [local, domain] = email.toLowerCase().split("@");
  if (!local || (domain !== "gmail.com" && domain !== "googlemail.com")) return null;
  const [name] = local.split("+");
  return { local: name.replaceAll(".", ""), tagged: local.includes("+") };
}

/**
 * Checks the address of someone signing up by email. Fails open: no key, an
 * Arcjet outage or a timeout lets the signup through, Turnstile still gates it.
 */
export async function checkSignupEmail(email: string, headers: Headers): Promise<EmailVerdict> {
  if (!ARCJET_KEY) return { deny: false, types: [] };
  try {
    const aj = (client ??= await build());
    const decision = await aj.protect(
      { getBody: async () => "" },
      {
        ip: headers.get("cf-connecting-ip") ?? "",
        method: "POST",
        protocol: "https:",
        host: headers.get("host") ?? "",
        path: "/api/auth/email-otp/send-verification-otp",
        headers,
        cookies: "",
        query: "",
        email,
      },
    );
    const verdict = verdictOf(decision.results as Parameters<typeof verdictOf>[0]);
    if (verdict.types.length) {
      console.warn(`[arcjet] ${MODE} ${verdict.deny ? "denied" : "would deny"} signup: ${verdict.types.join(",")}`);
    }
    return verdict;
  } catch (error) {
    console.error("[arcjet] email check failed, signup allowed", error);
    return { deny: false, types: [] };
  }
}
