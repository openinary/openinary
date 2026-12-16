"use client";

// On Base UI's Drawer, which is its Dialog plus the swipe: on a phone the
// dialog is a bottom sheet that a finger can throw away.
import { Drawer as Base } from "@base-ui/react/drawer";
import { cx } from "./cx";
import { Panel } from "./panel";
import { useMobile } from "./use-mobile";

/** Holds the open state. Renders nothing. */
export const Dialog: typeof Base.Root = Base.Root;

/** Opens the dialog. Give it the button: `render={<Button>Rename</Button>}`. */
export const DialogTrigger: typeof Base.Trigger = Base.Trigger;

/** Closes the dialog. Give it the button: `render={<Button>Cancel</Button>}`. */
export const DialogClose: typeof Base.Close = Base.Close;

export interface DialogContentProps extends Omit<Base.Popup.Props, "className" | "title"> {
  /** What the dialog is for. It names the dialog for screen readers. */
  title: React.ReactNode;
  /** One sentence under the title. */
  description?: React.ReactNode;
  /** The actions, the main one last. It stays in view while the body scrolls. */
  footer?: React.ReactNode;
  /** 460px, 506px or 680px wide, never more than the window. */
  size?: "small" | "base" | "large";
  className?: string;
}

/** The popup: a centered card, or a bottom sheet at 640px and under. */
export function DialogContent({ title, description, footer, size = "base", className, children, ...props }: DialogContentProps) {
  const still = !useMobile();
  return (
    // On a phone, the field being typed in stays above the keyboard.
    <Base.VirtualKeyboardProvider>
      <Base.Portal>
        <Base.Backdrop className="oi-backdrop" forceRender />
        <Base.Viewport className="oi-viewport oi-dialog-viewport" data-sheet="">
          <Base.Popup
            // The first field or button. On a phone, the sheet itself: no keyboard before it is asked for.
            initialFocus={still || undefined}
            {...props}
            className={cx("oi-panel oi-dialog oi-root", className)}
            data-size={size}
          >
            <Panel parts={Base} title={title} description={description} footer={footer} still={still}>
              {children}
            </Panel>
          </Base.Popup>
        </Base.Viewport>
      </Base.Portal>
    </Base.VirtualKeyboardProvider>
  );
}
