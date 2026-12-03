"use client";

import { AuBtn, AuHead, AuInput, AuOr } from "@openinary/dashboard";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { z } from "zod";

import { AuthSkeleton, SelfAuthSplit } from "@/components/auth-shell";
import { confirmPendingLoginMethod, forgetPendingLoginMethod, SsoButtons } from "@/components/sso-buttons";
import { authClient } from "@/lib/auth-client";
import { callbackErrorMessage } from "@/lib/auth-errors";
import logger from "@/lib/logger";
import { type AuthOptions, PASSWORD_ONLY, validateAuthConfig } from "@/lib/validate-auth-config";

const setupFormSchema = z
  .object({
    name: z.string().trim().min(1, { message: "Name is required." }),
    email: z.string().min(1, { message: "Email is required." }).email("Enter a valid email address."),
    password: z
      .string()
      .min(8, { message: "At least 8 characters." })
      .regex(/[A-Z]/, { message: "Add an uppercase letter." })
      .regex(/[a-z]/, { message: "Add a lowercase letter." })
      .regex(/[0-9]/, { message: "Add a number." })
      .regex(/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/, { message: "Add a special character." }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type SetupFormValues = z.infer<typeof setupFormSchema>;
type Field = keyof SetupFormValues;

export default function SetupPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [authOptions, setAuthOptions] = useState<AuthOptions>(PASSWORD_ONLY);
  const [values, setValues] = useState<SetupFormValues>({ name: "", email: "", password: "", confirmPassword: "" });
  const [errs, setErrs] = useState<Partial<Record<Field, string>>>({});
  const [submitting, setSubmitting] = useState(false);

  // A first SSO sign-in that failed comes back here with ?error=<code>.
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
    const checkAuthAndSetup = async () => {
      try {
        const configValidation = await validateAuthConfig();
        if (configValidation.authOptions) setAuthOptions(configValidation.authOptions);
        if (!configValidation.isValid) {
          setConfigError(configValidation.error || "Configuration error");
          setCheckingSetup(false);
          return;
        }
        const session = await authClient.getSession();
        if (session?.data?.session) {
          confirmPendingLoginMethod();
          router.push("/");
          return;
        }
        const response = await fetch("/api/check-setup");
        const data = await response.json();
        if (data.setupComplete) router.push("/login");
        else setCheckingSetup(false);
      } catch (err) {
        logger.error("Error checking auth/setup", { error: err });
        setCheckingSetup(false);
      }
    };
    checkAuthAndSetup();
  }, [router]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const parsed = setupFormSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) {
        const f = issue.path[0] as Field;
        next[f] ??= issue.message;
      }
      setErrs(next);
      return;
    }
    setErrs({});
    setSubmitting(true);
    try {
      // Not authClient.signUp: this endpoint refuses once an admin exists.
      const response = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: parsed.data.email, password: parsed.data.password, name: parsed.data.name }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "An error occurred while creating the account");
        setSubmitting(false);
        return;
      }
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "An error occurred while creating the account");
      setSubmitting(false);
    }
  };

  const { providers, passwordLogin } = authOptions;
  const field = (f: Field) => ({
    value: values[f],
    err: errs[f] ?? null,
    disabled: !!configError,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [f]: e.target.value }));
      if (errs[f]) setErrs((x) => ({ ...x, [f]: undefined }));
    },
  });

  return (
    <SelfAuthSplit title={passwordLogin ? "Create your account" : "Set up Openinary"}>
      {checkingSetup ? (
        <AuthSkeleton id="auth-setup" fields={4} />
      ) : (
        <>
          <AuHead
            title={passwordLogin ? "Create your account" : "Set up Openinary"}
            sub={
              passwordLogin
                ? "You’ll be the admin of this instance."
                : "Sign in with your organization's account. The first person to sign in becomes this instance's admin."
            }
          />
          {configError && <pre className="au-pre">{configError}</pre>}
          {providers.length > 0 && (
            <div className={configError ? "au-dim" : undefined} style={{ marginTop: configError ? 16 : 20 }}>
              <SsoButtons providers={providers} returnTo="/setup" disabled={!!configError} onError={setError} />
            </div>
          )}
          {providers.length > 0 && passwordLogin && <AuOr />}
          {!passwordLogin && error && (
            <span className="au-err" role="alert" style={{ display: "block", marginTop: 16 }}>
              {error}
            </span>
          )}
          {passwordLogin && (
            <form noValidate className={configError ? "au-stack au-dim" : "au-stack"} onSubmit={onSubmit}>
              <AuInput label="Name" autoComplete="name" placeholder="Your name" {...field("name")} />
              <AuInput label="Email" type="email" autoComplete="email" placeholder="you@company.com" {...field("email")} />
              <AuInput
                label="Password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                {...field("password")}
              />
              <AuInput label="Confirm password" type="password" autoComplete="new-password" {...field("confirmPassword")} />
              {error && (
                <span className="au-err" role="alert">
                  {error}
                </span>
              )}
              <AuBtn pri type="submit" loading={submitting} disabled={!!configError}>
                Create account
              </AuBtn>
            </form>
          )}
        </>
      )}
    </SelfAuthSplit>
  );
}
