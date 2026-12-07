"use client";

import { AuBig, AuBtn, AuHead, AuInput, AuLink, AuOr, LastUsed } from "@openinary/dashboard";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AuthSkeleton, SelfAuthSplit } from "@/components/auth-shell";
import {
  confirmPendingLoginMethod,
  forgetPendingLoginMethod,
  rememberLoginMethod,
  SsoButtons,
  useLastLoginMethod,
} from "@/components/sso-buttons";
import { authClient } from "@/lib/auth-client";
import { callbackErrorMessage, describeAuthError } from "@/lib/auth-errors";
import logger from "@/lib/logger";
import { type AuthOptions, PASSWORD_ONLY, validateAuthConfig } from "@/lib/validate-auth-config";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  // Password only until the server says otherwise: what every instance drew before SSO.
  const [authOptions, setAuthOptions] = useState<AuthOptions>(PASSWORD_ONLY);
  const lastMethod = useLastLoginMethod();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [forgot, setForgot] = useState(false);

  // A failed SSO callback lands back here with ?error=<code>. Read once, then
  // dropped from the address bar so a reload doesn't show it again.
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("error");
    if (!code) return;
    forgetPendingLoginMethod();
    setError(callbackErrorMessage(code));
    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const toSetupOrForm = async () => {
      const response = await fetch("/api/check-setup", { signal: AbortSignal.timeout(3000) });
      const data = await response.json();
      if (!isMounted) return;
      if (!data.setupComplete) router.push("/setup");
      else setCheckingSetup(false);
    };

    const checkAuthAndSetup = async () => {
      try {
        const configValidation = await validateAuthConfig();
        if (!isMounted) return;
        if (configValidation.authOptions) setAuthOptions(configValidation.authOptions);
        if (!configValidation.isValid) {
          setConfigError(configValidation.error || "Configuration error");
          setCheckingSetup(false);
          return;
        }
        const session = await authClient.getSession({ fetchOptions: { signal: AbortSignal.timeout(3000) } });
        if (!isMounted) return;
        if (session?.data?.session) {
          confirmPendingLoginMethod();
          router.push("/");
          return;
        }
        await toSetupOrForm();
      } catch (err) {
        logger.error("Error checking auth/setup", { error: err });
        if (!isMounted) return;
        // On error, still check setup status to avoid being stuck.
        try {
          await toSetupOrForm();
        } catch (setupErr) {
          logger.error("Error checking setup", { error: setupErr });
          if (isMounted) setCheckingSetup(false);
        }
      }
    };

    const timeoutId = setTimeout(() => {
      if (isMounted) {
        logger.warn("Auth check timeout - unblocking UI");
        setCheckingSetup(false);
      }
    }, 5000);
    checkAuthAndSetup().finally(() => {
      if (isMounted) clearTimeout(timeoutId);
    });
    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, [router]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const errs = {
      email: !email.trim() ? "Email is required." : !EMAIL.test(email.trim()) ? "Enter a valid email address." : undefined,
      password: !password ? "Password is required." : undefined,
    };
    setFieldErr(errs);
    if (errs.email || errs.password) return;

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      if (result?.data) {
        // An SSO click this tab abandoned earlier mustn't win once we land.
        forgetPendingLoginMethod();
        rememberLoginMethod("email");
        // The session cookie is stored before signIn resolves; a full load
        // makes the middleware see it on the first request.
        window.location.href = "/";
        return;
      }
      logger.error("[Login] Sign in failed - no data in result", { result });
      setError(
        result?.error?.status === 429
          ? "Too many attempts. Wait a minute, then try again."
          : describeAuthError(result?.error, "Sign in failed. Try again."),
      );
    } catch (err) {
      logger.error("[Login] Sign in error", { error: err });
      setError(err instanceof Error && err.message ? err.message : "Incorrect email or password.");
    }
    setSubmitting(false);
  };

  const { providers, passwordLogin } = authOptions;
  const hasSso = providers.length > 0;

  if (forgot) {
    return (
      <SelfAuthSplit title="Forgot password">
        <AuBig icon="lock" />
        <AuHead title="Forgot your password?" sub="Ask an admin of this instance. They reset it from Settings › Members." />
        <div className="au-stack" style={{ marginTop: 20 }}>
          <AuBtn onClick={() => setForgot(false)}>Back to sign in</AuBtn>
        </div>
      </SelfAuthSplit>
    );
  }

  return (
    <SelfAuthSplit title="Sign in">
      {checkingSetup ? (
        <AuthSkeleton id="auth-login" fields={2} />
      ) : (
        <>
          <AuHead title="Sign in" />
          {configError && <pre className="au-pre">{configError}</pre>}
          {hasSso && (
            <div className={configError ? "au-dim" : undefined} style={{ marginTop: configError ? 16 : 20 }}>
              <SsoButtons
                providers={providers}
                returnTo="/login"
                lastMethod={lastMethod}
                disabled={!!configError}
                onError={setError}
              />
            </div>
          )}
          {hasSso && passwordLogin && <AuOr />}
          {passwordLogin ? (
            <form noValidate className={configError ? "au-stack au-dim" : "au-stack"} onSubmit={onSubmit}>
              <AuInput
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                err={fieldErr.email || !!error}
                badge={hasSso && lastMethod === "email" ? <LastUsed /> : null}
                disabled={!!configError}
                onChange={(e) => setEmail(e.target.value)}
              />
              <AuInput
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                side={<AuLink onClick={() => setForgot(true)}>Forgot password?</AuLink>}
                err={fieldErr.password || error || null}
                disabled={!!configError}
                onChange={(e) => setPassword(e.target.value)}
              />
              <AuBtn pri type="submit" loading={submitting} disabled={!!configError}>
                Sign in
              </AuBtn>
            </form>
          ) : (
            <div className="au-stack" style={{ marginTop: 16 }}>
              {error && (
                <span className="au-err" role="alert">
                  {error}
                </span>
              )}
              {!hasSso && !configError && (
                // Password sign-in off and no provider: nothing to offer.
                <pre className="au-pre">
                  No sign-in method is configured on this instance.{"\n"}Set AUTH_PROVIDERS, or turn AUTH_PASSWORD_LOGIN
                  back on.
                </pre>
              )}
            </div>
          )}
        </>
      )}
    </SelfAuthSplit>
  );
}
