"use client";

import { AuBig, AuBtn, AuHead, AuInput, AuOr, AuWs } from "@openinary/dashboard";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";

import { AuthSkeleton, SelfAuthSplit } from "@/components/auth-shell";
import { rememberLoginMethod, SsoButtons } from "@/components/sso-buttons";
import { API_BASE_URL } from "@/lib/api-base-url";
import { authClient } from "@/lib/auth-client";
import { PASSWORD_ONLY, validateAuthConfig } from "@/lib/validate-auth-config";

type Preview = { email: string; role: string; state: "pending" | "expired" | "revoked" | "accepted"; workspace: string | null };

const api = (path: string, init?: RequestInit) => fetch(`${API_BASE_URL}/invitations/token/${path}`, init);

/** Someone's invite link (Settings › Members): their name and a password, or SSO with the invited address. */
export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const preview = useQuery({
    queryKey: ["invite", token],
    retry: false,
    queryFn: async (): Promise<Preview | null> => {
      const res = await api(encodeURIComponent(token));
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Couldn't open this invite. Try again.");
      return res.json();
    },
  });
  const options = useQuery({
    queryKey: ["auth-options"],
    queryFn: async () => (await validateAuthConfig()).authOptions ?? PASSWORD_ONLY,
  });
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<{ name?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const p = preview.data;
  const ws = p?.workspace || "Openinary";

  const accept = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = {
      name: name.trim() ? undefined : "Enter your name.",
      password: password.length >= 8 ? undefined : "Use at least 8 characters.",
    };
    setErr(errs);
    if (errs.name || errs.password || !p) return;
    setBusy(true);
    try {
      const res = await api(`${encodeURIComponent(token)}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), password }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message || "Couldn't create your account. Try again.");
      const signedIn = await authClient.signIn.email({ email: p.email, password });
      if (signedIn.error) throw new Error("Your account is ready. Sign in to continue.");
      rememberLoginMethod("email");
      window.location.href = "/";
    } catch (e) {
      setErr({ form: e instanceof Error ? e.message : "Couldn't create your account. Try again." });
      setBusy(false);
    }
  };

  if (preview.isPending || options.isPending)
    return (
      <SelfAuthSplit title="Join">
        <AuthSkeleton id="auth-invite" fields={2} />
      </SelfAuthSplit>
    );

  if (!p || p.state !== "pending")
    return (
      <SelfAuthSplit title="Invite">
        <AuBig icon={p?.state === "accepted" ? "check" : "link"} />
        <AuHead
          title={
            preview.isError
              ? "Couldn't open this invite"
              : p?.state === "accepted"
                ? "This invite was already used"
                : p?.state === "expired"
                  ? "This invite has expired"
                  : "This invite link doesn't work"
          }
          sub={
            preview.isError
              ? preview.error.message
              : p?.state === "accepted"
                ? "Sign in with the account it made."
                : "Ask an admin of this instance for a new link."
          }
        />
        <div className="au-stack" style={{ marginTop: 20 }}>
          {preview.isError ? (
            <AuBtn onClick={() => preview.refetch()}>Try again</AuBtn>
          ) : (
            <AuBtn onClick={() => (window.location.href = "/login")}>Go to sign in</AuBtn>
          )}
        </div>
      </SelfAuthSplit>
    );

  const { providers, passwordLogin } = options.data ?? PASSWORD_ONLY;
  return (
    <SelfAuthSplit title={`Join ${ws}`}>
      <AuWs name={ws} size={40} />
      <div style={{ marginTop: 16 }}>
        <AuHead title={`Join ${ws}`} sub={`You were invited as ${p.role === "admin" ? "an" : "a"} ${p.role}. Your account uses ${p.email}.`} />
      </div>
      {providers.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <SsoButtons providers={providers} returnTo={`/invite/${token}`} onError={(m) => setErr({ form: m })} />
        </div>
      )}
      {providers.length > 0 && passwordLogin && <AuOr />}
      {passwordLogin && (
        <form noValidate className="au-stack" style={providers.length ? undefined : { marginTop: 20 }} onSubmit={accept}>
          <AuInput label="Email" type="email" value={p.email} readOnly disabled />
          <AuInput
            label="Your name"
            autoComplete="name"
            autoFocus
            value={name}
            err={err.name}
            onChange={(e) => setName(e.target.value)}
          />
          <AuInput
            label="Password"
            type="password"
            autoComplete="new-password"
            value={password}
            err={err.password ?? err.form ?? null}
            onChange={(e) => setPassword(e.target.value)}
          />
          <AuBtn pri type="submit" loading={busy}>
            Create account
          </AuBtn>
        </form>
      )}
      {!passwordLogin && err.form && (
        <span className="au-err" role="alert">
          {err.form}
        </span>
      )}
    </SelfAuthSplit>
  );
}
