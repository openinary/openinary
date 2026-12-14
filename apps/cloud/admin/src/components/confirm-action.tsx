"use client";

import { Btn, I, Modal } from "@openinary/dashboard";
import { useId, useState } from "react";
import { toast } from "sonner";

/**
 * Every action in this panel goes through here. Nothing happens on a single
 * click: the dialog first spells out what the action will actually do, because
 * the interesting part is rarely what the button says. "Ban" does not stop the
 * CDN. "Change plan" collects no money. "Suspend" turns three unrelated
 * switches.
 *
 * `confirmWith` adds retyping for the actions with no undo: naming the thing
 * being destroyed is a deliberate act, an OK button is one misplaced click.
 *
 * `field` puts a ban reason or a plan id in front of the person confirming,
 * since it is part of the decision.
 */
export function ConfirmAction({
  label,
  trigger = "",
  icon,
  disabled,
  title,
  description,
  consequences,
  confirmLabel,
  destructive,
  confirmWith,
  field,
  onConfirm,
}: {
  label: string;
  /** The trigger's Btn variant: "", "pri", "sm", "danger" … */
  trigger?: string;
  icon?: string;
  disabled?: boolean;
  title: string;
  /** One sentence on what this is. */
  description: string;
  /** What it will actually cause, one line each, plainly. */
  consequences: string[];
  confirmLabel: string;
  destructive?: boolean;
  /** Requires typing this exact string first. Use where there is no undo. */
  confirmWith?: string;
  field?: {
    label: string;
    placeholder?: string;
    defaultValue?: string;
    /** Blocks confirmation while empty. */
    required?: boolean;
    /** Renders a select instead of free text. */
    options?: { value: string; label: string }[];
  };
  onConfirm: (value: string) => unknown;
}) {
  const fieldId = useId();
  const confirmId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const [value, setValue] = useState(field?.defaultValue ?? "");

  const ready = (!confirmWith || typed === confirmWith) && (!field?.required || value.trim().length > 0);

  // Reset on close so reopening never inherits a half-typed confirmation,
  // especially the retyped name, which would arrive already satisfied.
  const setOpenAndReset = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setTyped("");
      setValue(field?.defaultValue ?? "");
    }
  };

  const confirm = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      await onConfirm(value);
      setOpenAndReset(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* An "ic" trigger is the icon alone (a row's action); the label names it. */}
      {/\bic\b/.test(trigger) ? (
        <Btn v={trigger} disabled={disabled} title={label} aria-label={label} onClick={() => setOpen(true)}>
          {icon && <I n={icon} s="s" />}
        </Btn>
      ) : (
        <Btn v={trigger} icon={icon} disabled={disabled} onClick={() => setOpen(true)}>
          {label}
        </Btn>
      )}
      <Modal
        open={open}
        onOpenChange={setOpenAndReset}
        width={460}
        icon={
          destructive ? (
            <span className="okmark" style={{ background: "var(--red-bg)", color: "var(--red)" }}>
              <I n="trash" s="s" />
            </span>
          ) : undefined
        }
        title={title}
        desc={description}
        foot={
          <>
            <Btn onClick={() => setOpenAndReset(false)}>Cancel</Btn>
            <Btn
              v={destructive ? "ws-danger-solid" : "pri"}
              loading={busy}
              disabled={!ready}
              onClick={() => void confirm()}
            >
              {confirmLabel}
            </Btn>
          </>
        }
      >
        <form
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
        >
          <ul className="q" style={{ margin: 0, paddingLeft: 18, listStyle: "disc", display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5 }}>
            {consequences.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>

          {field && (
            <div>
              <label className="lbl" htmlFor={fieldId}>
                {field.label}
              </label>
              {field.options ? (
                <select id={fieldId} className="input" value={value} onChange={(e) => setValue(e.target.value)}>
                  {field.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={fieldId}
                  className="input"
                  value={value}
                  placeholder={field.placeholder}
                  onChange={(e) => setValue(e.target.value)}
                />
              )}
            </div>
          )}

          {confirmWith && (
            <div>
              <label className="lbl" htmlFor={confirmId}>
                Type <span className="mono">{confirmWith}</span> to confirm.
              </label>
              <input
                id={confirmId}
                className="input mono"
                autoComplete="off"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </div>
          )}
        </form>
      </Modal>
    </>
  );
}
