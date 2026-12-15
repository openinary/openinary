"use client";

import { Drawer as Base } from "@base-ui/react/drawer";
import { cx } from "./cx";
import { Panel } from "./panel";
import { useMobile } from "./use-mobile";

/** Holds the open state. Renders nothing. */
export const Drawer: typeof Base.Root = Base.Root;

/** Opens the drawer. Give it the button: `render={<Button>Details</Button>}`. */
export const DrawerTrigger: typeof Base.Trigger = Base.Trigger;

/** Closes the drawer. Give it the button: `render={<Button>Cancel</Button>}`. */
export const DrawerClose: typeof Base.Close = Base.Close;

export interface DrawerContentProps extends Omit<Base.Popup.Props, "className" | "title"> {
  /** What the drawer shows: the name of the file, the bucket or the key. It names the drawer for screen readers. */
  title: React.ReactNode;
  /** One line under the title. */
  description?: React.ReactNode;
  /** The actions, the main one last. It stays in view while the body scrolls. */
  footer?: React.ReactNode;
  /** 420px or 640px wide, never more than the window. */
  size?: "base" | "large";
  className?: string;
}

/** The panel: at the end side of the window, or a bottom sheet at 640px and under. */
export function DrawerContent({ title, description, footer, size = "base", className, children, ...props }: DrawerContentProps) {
  const still = !useMobile();
  return (
    // On a phone, the field being typed in stays above the keyboard.
    <Base.VirtualKeyboardProvider>
      <Base.Portal>
        <Base.Backdrop className="oi-backdrop" forceRender />
        <Base.Viewport className="oi-viewport oi-drawer-viewport" data-sheet="">
          <Base.Popup
            // The first field or button. On a phone, the sheet itself: no keyboard before it is asked for.
            initialFocus={still || undefined}
            {...props}
            className={cx("oi-panel oi-drawer oi-root", className)}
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
