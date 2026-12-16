"use client";

import { X } from "lucide-react";
import { Button } from "./button";

interface Parts {
  Title: React.ElementType;
  Description: React.ElementType;
  Close?: React.ElementType;
}

/** A body that scrolls with nothing to focus in it takes the focus itself, so the arrow keys can scroll it. */
function scrollByKeyboard(body: HTMLDivElement | null) {
  if (!body) return;
  const update = () => {
    const needed = body.scrollHeight > body.clientHeight && !body.querySelector("a[href], button, input, select, textarea, [tabindex]");
    if (needed) body.tabIndex = 0;
    else body.removeAttribute("tabindex");
  };
  const observer = new ResizeObserver(update);
  observer.observe(body);
  update(); // Before the first focus is given.
  return () => observer.disconnect();
}

/** @internal The inside of a Dialog, an Alert dialog and a Drawer. */
export function Panel({
  parts: { Title, Description, Close },
  title,
  description,
  footer,
  children,
  still,
}: {
  parts: Parts;
  title: React.ReactNode;
  description?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  /** No swipe: a centered dialog does not follow the mouse. */
  still?: boolean;
}) {
  return (
    <div className="oi-panel-inner" data-base-ui-swipe-ignore={still ? "" : undefined}>
      <div className="oi-panel-grab" aria-hidden />
      <div className="oi-panel-head">
        <div className="oi-panel-titles">
          <Title className="oi-panel-title">{title}</Title>
          {description && <Description className="oi-panel-description">{description}</Description>}
        </div>
      </div>
      {children != null && (
        <div ref={scrollByKeyboard} className="oi-panel-body oi-focus">
          {children}
        </div>
      )}
      {footer && <div className="oi-panel-foot">{footer}</div>}
      {/* Last, so the first focus goes to the first field. The CSS puts it in the corner. */}
      {Close && <Close className="oi-panel-close" render={<Button variant="ghost" size="small" icon={<X />} aria-label="Close" />} />}
    </div>
  );
}
