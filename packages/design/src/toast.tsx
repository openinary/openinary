"use client";

import { X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Toaster as Base } from "sonner";
import { Spinner } from "./spinner";

/** Shows a toast, from any client code: `toast.success("Link copied")`. It is sonner's own, so every part of the app shares one stack. */
export { toast } from "sonner";

export interface ToasterProps {
  /** How long a toast stays, in milliseconds. It waits while the pointer is over it. */
  duration?: number;
  /** A close button on every toast. A swipe closes one without it. */
  closeButton?: boolean;
}

const never = () => () => {};

/** The toasts, hanging from the top edge. Mount it once, at the root of the app. */
export function Toaster({ duration = 4000, closeButton }: ToasterProps) {
  // In the body: no parent can clip it, or put it under a dialog.
  const client = useSyncExternalStore(never, () => true, () => false);
  if (!client) return null;
  return createPortal(
    <Base
      className="oi-toaster"
      position="top-center"
      // A list, never a pile: each one is as wide as its text, so a longer one would stick out behind.
      expand
      offset={0}
      mobileOffset={0}
      // The other icons are sonner's own.
      icons={{ loading: <Spinner size={14} label={null} />, close: <X /> }}
      toastOptions={{
        duration,
        closeButton,
        // Sonner keeps the stack, the swipe and the timers. toast.css has the look.
        unstyled: true,
        classNames: {
          toast: "oi-toast oi-root oi-focus",
          icon: "oi-toast-icon",
          loader: "oi-toast-loader",
          content: "oi-toast-content",
          title: "oi-toast-title",
          description: "oi-toast-description",
          actionButton: "oi-toast-button oi-focus",
          cancelButton: "oi-toast-button oi-focus",
          closeButton: "oi-toast-close oi-focus",
        },
      }}
    />,
    document.body,
  );
}
