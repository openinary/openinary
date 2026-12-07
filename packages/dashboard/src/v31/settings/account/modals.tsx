"use client";

/**
 * The account pages' dialogs, in the prototype's modalShell() look: change
 * email (a code to the new address), set a password, and a confirmation that
 * can ask for a name to be typed (prototype deleteModal(), H29).
 */
import { useState } from "react";

import { Modal } from "../../overlays";
import { Btn, I } from "../../primitives";
import { errText, TextField } from "./form";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ChangeEmailModal({
  open,
  onOpenChange,
  current,
  sendCode,
  confirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: string;
  sendCode: (newEmail: string) => Promise<void>;
  confirm: (newEmail: string, code: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = email.trim().toLowerCase();
  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setEmail("");
      setCode("");
      setSent(false);
      setError(null);
    }
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errText(e, "Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const submit = () =>
    sent
      ? run(async () => {
          await confirm(next, code.trim());
          close(false);
        })
      : run(async () => {
          if (!EMAIL.test(next)) throw new Error("That isn’t a full email address.");
          if (next === current.toLowerCase()) throw new Error("That’s already your email.");
          await sendCode(next);
          setSent(true);
        });
  return (
    <Modal
      open={open}
      onOpenChange={close}
      title="Change your email"
      desc={sent ? `Enter the code sent to ${next}.` : "You’ll sign in with the new address from then on."}
      foot={
        <>
          {sent && (
            <Btn v="ghost" style={{ marginRight: "auto" }} disabled={busy} onClick={() => (setSent(false), setCode(""), setError(null))}>
              Use another address
            </Btn>
          )}
          <Btn onClick={() => close(false)}>Cancel</Btn>
          <Btn v="pri" loading={busy} disabled={sent ? code.trim().length < 6 : !next} onClick={submit}>
            {sent ? "Change email" : "Send code"}
          </Btn>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        style={{ display: "contents" }}
      >
        {sent ? (
          <TextField
            label="Code"
            value={code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            mono
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            error={error}
          />
        ) : (
          <TextField
            label="New email"
            type="email"
            value={email}
            autoComplete="email"
            autoFocus
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/**
 * Sets a password. With `needsCurrent` it is the person's own (current, then
 * new); without, an admin setting someone else's.
 */
export function PasswordModal({
  open,
  onOpenChange,
  title,
  desc,
  needsCurrent,
  submitLabel,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  desc?: React.ReactNode;
  needsCurrent?: boolean;
  submitLabel: string;
  onSubmit: (next: string, current?: string) => Promise<void>;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = next.length > 0 && next.length < 8;
  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setCurrent("");
      setNext("");
      setError(null);
    }
  };
  const valid = next.length >= 8 && (!needsCurrent || current.length > 0);
  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(next, needsCurrent ? current : undefined);
      close(false);
    } catch (e) {
      setError(errText(e, "Couldn't set the password."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onOpenChange={close}
      title={title}
      desc={desc}
      foot={
        <>
          <Btn onClick={() => close(false)}>Cancel</Btn>
          <Btn v="pri" loading={busy} disabled={!valid} onClick={submit}>
            {submitLabel}
          </Btn>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        style={{ display: "contents" }}
      >
        {needsCurrent && (
          <TextField
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={current}
            autoFocus
            onChange={(e) => setCurrent(e.target.value)}
          />
        )}
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          value={next}
          autoFocus={!needsCurrent}
          onChange={(e) => setNext(e.target.value)}
          help="At least 8 characters."
          error={error ?? (short ? "At least 8 characters." : undefined)}
        />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** A destructive action, confirmed; with `typeToConfirm`, only once that text is typed. */
export function ConfirmModal({
  open,
  onOpenChange,
  title,
  desc,
  hint,
  typeToConfirm,
  action,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  desc?: React.ReactNode;
  hint?: React.ReactNode;
  typeToConfirm?: string;
  action: string;
  onConfirm: () => Promise<void>;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = !typeToConfirm || typed.trim() === typeToConfirm.trim();
  const close = (o: boolean) => {
    if (busy) return;
    onOpenChange(o);
    if (!o) {
      setTyped("");
      setError(null);
    }
  };
  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      setBusy(false);
      close(false);
    } catch (e) {
      setError(errText(e, "That didn’t work. Try again."));
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onOpenChange={close}
      title={title}
      desc={desc}
      icon={
        <span className="okmark sa-dangermark">
          <I n="trash" s="s" />
        </span>
      }
      foot={
        <>
          <Btn onClick={() => close(false)}>Cancel</Btn>
          <Btn v="sa-danger-fill" loading={busy} disabled={!ok} onClick={submit}>
            {action}
          </Btn>
        </>
      }
    >
      {hint && (
        <div className="hint">
          <I n="db" s="s" />
          <span>{hint}</span>
        </div>
      )}
      {typeToConfirm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          style={{ display: "contents" }}
        >
          <TextField
            label={
              <>
                Type <b style={{ fontWeight: 500 }}>{typeToConfirm}</b> to confirm
              </>
            }
            value={typed}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setTyped(e.target.value)}
          />
        </form>
      )}
      {error && (
        <div className="help sa-err" role="alert">
          {error}
        </div>
      )}
    </Modal>
  );
}
