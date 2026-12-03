"use client";

import {
  AuBtn,
  AuHead,
  AuInput,
  AuLink,
  AuOr,
  AuOtp,
  AuSocial,
  AuSplit,
  AuWs,
  GITHUB_ICON,
  GOOGLE_ICON,
  LastUsed,
} from "@openinary/dashboard";
import { PLANS, UPGRADE_PLAN } from "@openinary/plans";
import { SITE_URL } from "@openinary/site";
import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useTurnstile } from "@/hooks/use-turnstile";
import { authClient } from "@/lib/auth-client";
import { capturePlanIntent, wantsPaidPlan } from "@/lib/plan-intent";
import { orpc } from "@/utils/orpc";

const ONBOARDING_ROUTE = "/get-started";
const PAID = PLANS[UPGRADE_PLAN.id];
const RESEND_AFTER = 60;
// Deliberately loose: the server checks the address, this only catches typos.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * There is no separate sign-up route: the same email-code endpoint registers
 * a first-time visitor, so "did this just create an account?" is read off the
 * user it hands back (written milliseconds ago). Google and GitHub take the
 * exact path instead (newUserCallbackURL). A minute of slack absorbs clock skew.
 */
function isFreshAccount(createdAt: Date | string) {
  return Date.now() - new Date(createdAt).getTime() < 60_000;
}

// The last-used method lives in a cookie. The layout reads it on the server
// so the first paint already greets a returning visitor; the effect only
// catches a change made since that render.
function useLastLoginMethod(hint: string | null) {
  const [method, setMethod] = useState(hint);
  useEffect(() => {
    setMethod(authClient.getLastUsedLoginMethod());
  }, []);
  return method;
}

/** Better Auth's error as a sentence for this page. */
function sayError(error: { status?: number; code?: string; message?: string }, fallback: string) {
  if (error.status === 429) return "Too many attempts. Wait a minute, then try again.";
  if (error.code === "INVALID_OTP" || error.code === "OTP_EXPIRED") return "That code is wrong or has expired.";
  if (error.code === "TOO_MANY_ATTEMPTS") return "Too many wrong codes. Send a new one.";
  return error.message || fallback;
}

const roleLabel = (role: string) => (role === "admin" ? "Admin" : "Member");

/**
 * Cloud's one signed-out page (L01-L03): sign in or sign up with Google,
 * GitHub or an emailed code. On an invitation link it names the team and the
 * address the invitation went to.
 */
export default function SignInForm({ lastMethodHint = null }: { lastMethodHint?: string | null }) {
  const router = useRouter();
  const captcha = useTurnstile();
  const lastMethod = useLastLoginMethod(lastMethodHint);
  const pathname = usePathname();
  const inviteId = pathname.match(/^\/invite\/([^/]+)/)?.[1];
  const invite = useQuery({
    ...orpc.team.invitationPreview.queryOptions({ input: { id: inviteId ?? "" } }),
    enabled: !!inviteId,
    retry: false,
  });
  const preview = invite.data;

  const [email, setEmail] = useState("");
  // The address the code went to. Empty = still on the email step.
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [emailErr, setEmailErr] = useState<string | null>(null);
  const [codeErr, setCodeErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [social, setSocial] = useState<"google" | "github" | null>(null);
  const [resendIn, setResendIn] = useState(0);
  // Came from the site's Pay as you go button. Captured here too: this
  // effect runs before AppShell's on the very first render.
  const [paidIntent, setPaidIntent] = useState(false);
  useEffect(() => {
    capturePlanIntent();
    setPaidIntent(wantsPaidPlan());
  }, []);
  // The invitation's address, prefilled once known.
  useEffect(() => {
    if (preview?.email) setEmail((e) => e || preview.email);
  }, [preview?.email]);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const sendCode = async (to: string) => {
    setSending(true);
    const headers = await captcha.headers();
    if (!headers) {
      setEmailErr("The security check didn't finish. Try again.");
      captcha.reset();
      setSending(false);
      return false;
    }
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email: to, type: "sign-in" }, { headers });
    // Turnstile tokens are single-use: a retry or a resend needs a fresh one.
    captcha.reset();
    setSending(false);
    if (error) {
      const msg = sayError(error, "Could not send the code. Try again.");
      if (sentTo) setCodeErr(msg);
      else setEmailErr(msg);
      return false;
    }
    // Succeeds even for an address with no account when sign-up is closed:
    // the server deliberately won't say which emails exist.
    setSentTo(to);
    setResendIn(RESEND_AFTER);
    return true;
  };

  const verify = async (otp: string) => {
    if (verifying || otp.length !== 6) return;
    setVerifying(true);
    setCodeErr(null);
    const { data, error } = await authClient.signIn.emailOtp({ email: sentTo, otp });
    if (error) {
      setCodeErr(sayError(error, "Could not sign in. Try again."));
      setVerifying(false);
      return;
    }
    // Mid MCP OAuth flow, the server answers with where to go next.
    const next = data as { redirect?: boolean; url?: string };
    if (next.redirect && next.url) {
      window.location.assign(next.url);
      return;
    }
    toast.success("Sign in successful");
    // Signing in needs no redirect: useSession picks up the session and the
    // gate swaps this form for the dashboard. A brand new account goes to
    // the setup guide, except on an invitation, which it came to accept.
    if (isFreshAccount(data.user.createdAt) && !inviteId) router.push(ONBOARDING_ROUTE);
  };

  const signInWith = (provider: "google" | "github") => {
    setSocial(provider);
    const here = `${window.location.origin}${inviteId ? pathname : ""}`;
    authClient.signIn.social(
      {
        provider,
        // Relative URLs would resolve against the auth server: send the absolute one.
        callbackURL: here,
        // Only used when the callback created the account.
        newUserCallbackURL: inviteId ? here : `${window.location.origin}${ONBOARDING_ROUTE}`,
      },
      {
        onError: ({ error }) => {
          toast.error(sayError(error, "Could not start the sign-in."));
          setSocial(null);
        },
      },
    );
  };

  const backToEmail = () => {
    setSentTo("");
    setCode("");
    setCodeErr(null);
  };

  const foot = (
    <span>
      By continuing, you agree to the{" "}
      <a href={`${SITE_URL}/terms`} target="_blank" rel="noreferrer">
        Terms
      </a>{" "}
      and{" "}
      <a href={`${SITE_URL}/privacy`} target="_blank" rel="noreferrer">
        Privacy Policy
      </a>
      .
    </span>
  );

  // The Turnstile widget stays mounted across both steps (same place in the
  // tree): it is rendered once into this node. It takes no room unless
  // Cloudflare asks for a click.
  const turnstile = <div ref={captcha.containerRef} className={captcha.interactive ? "au-turnstile" : "au-turnstile off"} />;

  const codeStep = sentTo && (
      <>
        <AuHead
          title="Check your email"
          sub={
            <>
              We sent a 6-digit code to <b>{sentTo}</b>.
            </>
          }
        />
        <form
          className="au-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void verify(code);
          }}
        >
          <AuOtp
            value={code}
            err={!!codeErr}
            disabled={verifying}
            onChange={(v) => {
              setCode(v);
              if (codeErr) setCodeErr(null);
            }}
            // Submit on the last digit, typed or pasted.
            onComplete={(v) => void verify(v)}
          />
          {codeErr && (
            <span className="au-err au-c" role="alert">
              {codeErr}
            </span>
          )}
          <AuBtn pri type="submit" loading={verifying} disabled={code.length !== 6}>
            Sign in
          </AuBtn>
        </form>
        <div className="au-row">
          <AuLink onClick={backToEmail}>Use another email</AuLink>
          {resendIn > 0 ? (
            <span className="f">
              Resend in 0:{String(resendIn).padStart(2, "0")}
            </span>
          ) : (
            <AuLink
              disabled={sending}
              onClick={async () => {
                setCode("");
                setCodeErr(null);
                if (await sendCode(sentTo)) toast.success(`New code sent to ${sentTo}`);
              }}
            >
              {sending ? "Sending..." : "Resend code"}
            </AuLink>
          )}
        </div>
      </>
  );

  // On an invitation the page names the team; this page signs in *and* up,
  // so it only says "Welcome back" when the last-used cookie proves it.
  const head = preview ? (
    <>
      <div className="au-card">
        <AuWs name={preview.teamName} size={28} />
        <div>
          <b className="trunc">{preview.teamName}</b>
          <div className="f">
            {preview.inviterName} invited you as {roleLabel(preview.role)}
          </div>
        </div>
      </div>
      <AuHead
        title={`Sign in to join ${preview.teamName}`}
        sub={
          <>
            Use <b>{preview.email}</b>, the address the invitation went to.
          </>
        }
      />
    </>
  ) : lastMethod ? (
    <AuHead title="Welcome back" />
  ) : paidIntent ? (
    <AuHead
      title="Start pay as you go"
      sub={`$${PAID.monthlyUsd} minimum a month, $${PAID.creditUsd} of usage included.`}
    />
  ) : (
    <AuHead title="Sign in to Openinary" sub="New here? The same steps create your account." />
  );

  const emailStep = (
    <>
      {head}
      <div className="au-stack">
        <AuSocial
          icon={GOOGLE_ICON}
          label="Continue with Google"
          lastUsed={lastMethod === "google"}
          loading={social === "google"}
          disabled={!!social}
          onClick={() => signInWith("google")}
        />
        <AuSocial
          icon={GITHUB_ICON}
          label="Continue with GitHub"
          lastUsed={lastMethod === "github"}
          loading={social === "github"}
          disabled={!!social}
          onClick={() => signInWith("github")}
        />
      </div>
      <AuOr />
      <form
        className="au-stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const to = email.trim();
          if (!EMAIL.test(to)) {
            setEmailErr("Enter a valid email address.");
            return;
          }
          setEmailErr(null);
          void sendCode(to);
        }}
      >
        <AuInput
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          err={emailErr}
          badge={lastMethod === "email" ? <LastUsed /> : null}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailErr) setEmailErr(null);
          }}
        />
        <AuBtn pri type="submit" loading={sending}>
          Continue with email
        </AuBtn>
      </form>
    </>
  );

  return (
    <AuSplit
      title={sentTo ? "Check your email" : preview ? `Join ${preview.teamName}` : "Sign in"}
      edition="Cloud"
      brandHref={SITE_URL}
      shot="/auth-shot.webp"
      foot={foot}
    >
      {codeStep || emailStep}
      {turnstile}
    </AuSplit>
  );
}
