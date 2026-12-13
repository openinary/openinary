"use client";

import { AuBig, AuBtn, AuHead, AuSplit } from "@openinary/dashboard";
import { SITE_URL } from "@openinary/site";
import { useState } from "react";

import { useTurnstile } from "@/hooks/use-turnstile";
import { authClient } from "@/lib/auth-client";

/**
 * Claiming the workspace a coding agent opened (server lib/agent-provision.ts).
 * A button rather than claiming on load: mail scanners open every link in an
 * email, and the link would be spent before the person ever saw it.
 */
export function ClaimView({ token }: { token: string }) {
  const turnstile = useTurnstile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : "This claim link is incomplete. Open it from the email again.");

  const claim = async () => {
    setBusy(true);
    setError(null);
    const headers = await turnstile.headers();
    if (!headers) {
      setError("The security check didn't finish. Try again.");
      turnstile.reset();
      setBusy(false);
      return;
    }
    const { error: failed } = await authClient.$fetch("/agent/claim", {
      method: "POST",
      body: { token },
      headers,
    });
    if (failed) {
      setError(failed.message ?? "Something went wrong. Try again.");
      turnstile.reset();
      setBusy(false);
      return;
    }
    // A full load, so the shell starts from the new session.
    location.replace("/");
  };

  return (
    <div className="ob-fixed">
      <AuSplit
        title="Claim your workspace"
        edition="Cloud"
        brandHref={SITE_URL}
        shot="/auth-shot.webp"
        foot={<span>© Openinary {new Date().getFullYear()}</span>}
      >
        <AuBig icon="mail" />
        <AuHead
          title="Claim your workspace"
          sub={
            error ??
            "Your coding agent set up an Openinary workspace for you. Claim it to keep its files and API key. You'll sign in with the address this link was sent to."
          }
        />
        <div ref={turnstile.containerRef} />
        <div className="au-stack" style={{ marginTop: 20 }}>
          <AuBtn pri loading={busy} disabled={busy || !token} onClick={claim}>
            Claim workspace
          </AuBtn>
        </div>
      </AuSplit>
    </div>
  );
}
