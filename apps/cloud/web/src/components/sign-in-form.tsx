"use client";

import { useTabTitle } from "@openinary/dashboard";
import { useForm } from "@tanstack/react-form";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import z from "zod";
import { useTurnstile } from "@/hooks/use-turnstile";
import { authClient } from "@/lib/auth-client";
import { capturePlanIntent, wantsPaidPlan } from "@/lib/plan-intent";
import { Logo } from "./logo";
import { AuthSplit } from "@openinary/dashboard/ui/auth-split";
import {
  AuthSeparator,
  GITHUB_ICON,
  GOOGLE_ICON,
  LastUsedBadge,
  SocialButton,
} from "@openinary/dashboard/ui/social-button";
import { PLANS, UPGRADE_PLAN } from "@openinary/plans";
import { SITE_URL } from "@openinary/site";
import { Button, Input, Label } from "@openinary/ui";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "./ui/input-otp";

const ONBOARDING_ROUTE = "/get-started";
const PAID = PLANS[UPGRADE_PLAN.id];

/**
 * There is no separate sign-up route - the same email-code endpoint registers
 * a first-time visitor - so "did this just create an account?" is read off the
 * user it hands back: the row was written milliseconds ago, in the very
 * request whose response this is. Google and GitHub take the exact path instead
 * (newUserCallbackURL, decided server-side), so this only covers the code.
 *
 * A minute of slack absorbs clock skew; a returning account is days old, and
 * a skew large enough to make one look fresh would have to match its age.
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

function OAuthButton({
  provider,
  lastUsed,
}: {
  provider: "google" | "github";
  lastUsed: boolean;
}) {
  const [loading, setLoading] = useState(false);
  return (
    <SocialButton
      icon={provider === "github" ? GITHUB_ICON : GOOGLE_ICON}
      label={provider === "github" ? "Login with GitHub" : "Login with Google"}
      loading={loading}
      lastUsed={lastUsed}
      onClick={() => {
        setLoading(true);
        authClient.signIn.social(
          // callbackURL is relative to the auth server (:3000); redirect back
          // to this web app's origin (:3001) instead.
          {
            provider,
            callbackURL: window.location.origin,
            // Only used when the callback actually created the account, so
            // returning users still land on their library.
            newUserCallbackURL: `${window.location.origin}${ONBOARDING_ROUTE}`,
          },
          {
            onError: (error) => {
              toast.error(error.error.message);
              setLoading(false);
            },
          },
        );
      }}
    />
  );
}

function AuthFooter() {
  return (
    <div className="text-pretty px-6 text-center text-ds-faint text-xs [&_a]:underline [&_a]:underline-offset-4 [&_a]:hover:text-ds-text">
      By continuing, you agree to our{" "}
      <a
        href={`${SITE_URL}/terms`}
        target="_blank"
        rel="noreferrer"
      >
        Terms of Service
      </a>{" "}
      and{" "}
      <a
        href={`${SITE_URL}/privacy`}
        target="_blank"
        rel="noreferrer"
      >
        Privacy Policy
      </a>
      .
    </div>
  );
}

export default function SignInForm({
  lastMethodHint = null,
}: {
  lastMethodHint?: string | null;
}) {
  const router = useRouter();
  const captcha = useTurnstile();
  const lastMethod = useLastLoginMethod(lastMethodHint);
  // The address the code went to. Empty = still on the email step; no valid
  // email is ever "", so it doubles as the step flag.
  const [sentTo, setSentTo] = useState("");
  // Came from the site's Pay as you go button. Captured here too: this
  // effect runs before AppShell's on the very first render.
  const [paidIntent, setPaidIntent] = useState(false);
  useEffect(() => {
    capturePlanIntent();
    setPaidIntent(wantsPaidPlan());
  }, []);
  useTabTitle(`${sentTo ? "Check your email" : "Sign in"} · Openinary Cloud`);

  // One form across both steps: same submit button, and the email is still
  // there when the code comes back. useForm re-applies these options on every
  // render, so the validator and handler always see the current step.
  const form = useForm({
    defaultValues: {
      email: "",
      otp: "",
    },
    onSubmit: async ({ value }) => {
      if (!sentTo) {
        const headers = await captcha.headers();
        if (!headers) {
          toast.error("Please complete the captcha");
          captcha.reset();
          return;
        }
        await authClient.emailOtp.sendVerificationOtp(
          {
            email: value.email,
            type: "sign-in",
          },
          {
            headers,
            // Succeeds even for an address with no account when sign-up is
            // closed: the server deliberately won't say which emails exist.
            onSuccess: () => {
              setSentTo(value.email);
            },
            onError: (error) => {
              toast.error(error.error.message);
              // Turnstile tokens are single-use - a retry needs a fresh one.
              captcha.reset();
            },
          },
        );
        return;
      }

      await authClient.signIn.emailOtp(
        {
          email: sentTo,
          otp: value.otp,
        },
        {
          // Signing in needs no redirect: useSession picks up the new session
          // and the "/" gate swaps this form for the dashboard. Signing *up*
          // does - a brand new account has nothing to show in the library.
          onSuccess: ({ data }) => {
            // Mid MCP OAuth flow, the server answers with where to go next
            // (the consent page, or straight back to the agent).
            const next = data as { redirect?: boolean; url?: string };
            if (next.redirect && next.url) {
              window.location.assign(next.url);
              return;
            }
            toast.success("Sign in successful");
            if (isFreshAccount(data.user.createdAt)) {
              router.push(ONBOARDING_ROUTE);
            }
          },
          onError: (error) => {
            toast.error(error.error.message);
          },
        },
      );
    },
    validators: {
      onSubmit: z.object({
        email: z.email("Invalid email address"),
        // Only demanded once there is a code to type.
        otp: sentTo
          ? z.string().length(6, "Enter the 6-digit code")
          : z.string(),
      }),
    },
  });

  const backToEmail = () => {
    setSentTo("");
    form.setFieldValue("otp", "");
    // The token that sent the last code is spent; the widget needs to hand
    // out a new one before another send.
    captcha.reset();
  };

  return (
    <AuthSplit>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
        <div className="flex w-full max-w-[356px] flex-col gap-6">
          <a
            href={SITE_URL}
            className="mb-10 self-center text-foreground"
          >
            <Logo className="h-6 w-auto" />
          </a>

          <div>
            <div className="text-center">
              {/* This page signs in *and* signs up, so it only greets someone as
                returning when the last-used cookie proves they are - otherwise
                it stays neutral. Same cookie as the badge below, read on
                the server so the first paint is already right. */}
              <h1 className="font-semibold text-[20px]/7 tracking-[-0.015em]">
                {sentTo
                  ? "Check your email"
                  : lastMethod
                    ? "Welcome back"
                    : paidIntent
                      ? "Start pay as you go"
                      : "Welcome to Openinary Cloud"}
              </h1>
              <p className="mt-2 text-pretty text-[14px]/5 text-ds-muted">
                {sentTo ? (
                  `We sent a 6-digit code to ${sentTo}`
                ) : lastMethod ? (
                  "Continue with the method you used last time."
                ) : paidIntent ? (
                  <>
                    Create your account, then confirm Pay as you go.
                    <br />
                    ${PAID.monthlyUsd} minimum usage, ${PAID.creditUsd} of usage
                    included every month.
                  </>
                ) : (
                  <>
                    Sign in or create your account.
                    <br />
                    We'll email you a 6-digit code.
                  </>
                )}
              </p>
            </div>
            <div className="mt-8">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  void form.handleSubmit();
                }}
                className="grid gap-5"
              >
                {!sentTo && (
                  <>
                    <div className="grid gap-3">
                      <OAuthButton
                        provider="google"
                        lastUsed={lastMethod === "google"}
                      />
                      <OAuthButton
                        provider="github"
                        lastUsed={lastMethod === "github"}
                      />
                    </div>

                    <AuthSeparator />

                    <form.Field name="email">
                      {(field) => (
                        <div className="grid gap-2">
                          <Label htmlFor={field.name}>Email</Label>
                          <LastUsedBadge show={lastMethod === "email"}>
                            <Input
                              id={field.name}
                              name={field.name}
                              type="email"
                              autoComplete="email"
                              placeholder="m@example.com"
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(e) =>
                                field.handleChange(e.target.value)
                              }
                            />
                          </LastUsedBadge>
                          {field.state.meta.errors.map((error) => (
                            <p
                              key={error?.message}
                              className="text-destructive text-sm"
                            >
                              {error?.message}
                            </p>
                          ))}
                        </div>
                      )}
                    </form.Field>
                  </>
                )}

                {sentTo && (
                  <form.Field name="otp">
                    {(field) => (
                      <div className="grid gap-2">
                        <Label htmlFor={field.name} className="sr-only">
                          Code
                        </Label>
                        <InputOTP
                          id={field.name}
                          name={field.name}
                          maxLength={6}
                          // Only field on this step, reached by an explicit
                          // submit, so focus is where the user is already looking.
                          // (autoComplete="one-time-code" is the component's own
                          // default, which is what lets the OS offer the code.)
                          autoFocus
                          containerClassName="justify-center"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(value) => {
                            field.handleChange(value);
                            // Submit on the last digit - typing it, or pasting
                            // the whole code at once. Fixing a wrong code drops
                            // back under six, so the correction re-submits too.
                            if (value.length === 6) void form.handleSubmit();
                          }}
                        >
                          <InputOTPGroup>
                            {[0, 1, 2, 3, 4, 5].map((i) => (
                              <InputOTPSlot key={i} index={i} />
                            ))}
                          </InputOTPGroup>
                        </InputOTP>
                        {field.state.meta.errors.map((error) => (
                          <p
                            key={error?.message}
                            className="text-center text-destructive text-sm"
                          >
                            {error?.message}
                          </p>
                        ))}
                      </div>
                    )}
                  </form.Field>
                )}

                <div className="grid">
                  {/* Stays mounted across both steps: the widget is rendered once
                  into this node, and unmounting it would leave the email step
                  captcha-less on the way back. It takes no room unless
                  Cloudflare asks for a click. */}
                  <div
                    ref={captcha.containerRef}
                    className={
                      captcha.interactive && !sentTo
                        ? "mb-5 flex justify-center"
                        : "h-0 overflow-hidden"
                    }
                  />

                  <form.Subscribe>
                    {(state) => (
                      <Button
                        type="submit"
                        className="w-full"
                        disabled={!state.canSubmit || state.isSubmitting}
                      >
                        {state.isSubmitting ? (
                          <Loader2
                            className="animate-spin"
                            aria-label="Loading"
                          />
                        ) : sentTo ? (
                          "Sign in"
                        ) : (
                          "Send code"
                        )}
                      </Button>
                    )}
                  </form.Subscribe>
                </div>

                {sentTo && (
                  <button
                    type="button"
                    onClick={backToEmail}
                    className="text-center text-muted-foreground text-sm underline underline-offset-4 hover:text-primary"
                  >
                    Use a different email
                  </button>
                )}
              </form>
            </div>
          </div>

          <AuthFooter />
        </div>
      </div>
    </AuthSplit>
  );
}
