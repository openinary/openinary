"use client";

import { AlertDialog as Base } from "@base-ui/react/alert-dialog";
import { createContext, useContext, useMemo, useRef, useState } from "react";
import { Button } from "./button";
import { cx } from "./cx";
import { Field } from "./field";
import { Input } from "./input";
import { Panel } from "./panel";

/** How the content closes the dialog, and holds it open while its action runs. */
const Context = createContext<{ busy: React.RefObject<boolean>; close: () => void } | null>(null);

export interface AlertDialogProps extends Omit<Base.Root.Props, "children"> {
  children: React.ReactNode;
}

/** Holds the open state. Renders nothing. A click outside does not close it. */
export function AlertDialog({ onOpenChange, ...props }: AlertDialogProps) {
  const actions = useRef<Base.Root.Actions>(null);
  const busy = useRef(false);
  const context = useMemo(() => ({ busy, close: () => actions.current?.close() }), []);
  return (
    <Context.Provider value={context}>
      <Base.Root
        {...props}
        actionsRef={actions}
        onOpenChange={(open, details) => {
          // Escape while the request runs: the answer is still to come.
          if (!open && busy.current) details.cancel();
          else onOpenChange?.(open, details);
        }}
      />
    </Context.Provider>
  );
}

/** Opens the dialog. Give it the button: `render={<Button variant="danger">Delete</Button>}`. */
export const AlertDialogTrigger: typeof Base.Trigger = Base.Trigger;

export interface AlertDialogContentProps extends Omit<Base.Popup.Props, "className" | "title" | "children"> {
  /** The question, with the name of what it is about: "Delete hero-banner.jpg?". */
  title: React.ReactNode;
  /** What happens next, and whether it can be undone. */
  description?: React.ReactNode;
  /** The label of the main button: the verb of the question, "Delete file". */
  action: string;
  /** Runs the action. Return its promise: the button loads until it settles, then the dialog closes. If it rejects, the dialog stays open and shows the message of the error. */
  onAction: () => unknown;
  /** The label of the button that backs out. */
  cancel?: string;
  /** `danger` when something is lost, `primary` when it is only a question. */
  variant?: "danger" | "primary";
  /** A name to type before the main button works, for what cannot be undone. */
  confirmText?: string;
  className?: string;
  /** More to read before choosing: the list of what is deleted. */
  children?: React.ReactNode;
}

/** The popup: a question, a way out, and one action. */
export function AlertDialogContent({ className, title, description, action, onAction, cancel, variant, confirmText, children, ...props }: AlertDialogContentProps) {
  return (
    <Base.Portal>
      <Base.Backdrop className="oi-backdrop" forceRender />
      <Base.Viewport className="oi-viewport oi-dialog-viewport" data-sheet="">
        <Base.Popup {...props} className={cx("oi-panel oi-dialog oi-alert-dialog oi-root", className)} data-size="small">
          {/* Its own component: what was typed and what failed are gone at the next opening. */}
          <Question {...{ title, description, action, onAction, cancel, variant, confirmText, children }} />
        </Base.Popup>
      </Base.Viewport>
    </Base.Portal>
  );
}

function Question({
  title,
  description,
  action,
  onAction,
  cancel = "Cancel",
  variant = "danger",
  confirmText,
  children,
}: Pick<AlertDialogContentProps, "title" | "description" | "action" | "onAction" | "cancel" | "variant" | "confirmText" | "children">) {
  const { busy, close } = useContext(Context)!;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [typed, setTyped] = useState("");
  const ready = confirmText === undefined || typed.trim() === confirmText;

  const run = async () => {
    if (!ready || busy.current) return;
    setError(undefined);
    try {
      const result = onAction();
      if (result instanceof Promise) {
        busy.current = true;
        setLoading(true);
        await result;
      }
      busy.current = false;
      close();
    } catch (e) {
      busy.current = false;
      setLoading(false);
      setError(e instanceof Error && e.message ? e.message : "That did not work. Try again.");
    }
  };

  return (
    <Panel
      parts={{ Title: Base.Title, Description: Base.Description }}
      title={title}
      description={description}
      footer={
        <>
          <Base.Close disabled={loading} render={<Button>{cancel}</Button>} />
          <Button variant={variant} loading={loading} disabled={!ready} onClick={run}>
            {action}
          </Button>
        </>
      }
    >
      {children}
      {confirmText !== undefined && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <Field
            label={
              <>
                Type <b className="oi-alert-dialog-name">{confirmText}</b> to confirm
              </>
            }
          >
            <Input value={typed} onValueChange={setTyped} readOnly={loading} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </Field>
        </form>
      )}
      {/* There before it speaks, or screen readers miss it. */}
      <p className="oi-alert-dialog-error" role="alert">
        {error}
      </p>
    </Panel>
  );
}
