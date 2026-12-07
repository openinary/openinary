"use client";

import { useDocumentTitle } from "../../../hooks/use-document-title";
import { cx } from "../../primitives";

/**
 * Every settings page (prototype sh1()): the page, its title with actions on
 * the right, then the content. `form` narrows it to the prototype's form width
 * (Profile, Appearance, General); tables take the whole width.
 */
export function SettingsPage({
  title,
  acts,
  form,
  className,
  children,
}: {
  title: string;
  acts?: React.ReactNode;
  form?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  useDocumentTitle(title);
  return (
    <div className={cx("page", form && "form", className)}>
      <div className="sh1">
        <h1>{title}</h1>
        {acts && <div className="acts">{acts}</div>}
      </div>
      {children}
    </div>
  );
}
