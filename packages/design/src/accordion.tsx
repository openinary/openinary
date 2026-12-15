"use client";

import { Accordion as Base } from "@base-ui/react/accordion";
import { ChevronDown } from "lucide-react";
import { cx } from "./cx";

export interface AccordionProps extends Omit<Base.Root.Props, "className" | "render" | "orientation"> {
  /** `card` draws one box around the items, `plain` only the lines between them. */
  variant?: "card" | "plain";
  /** Width, margin and position only. */
  className?: string;
}

/** Sections that open under their title. Holds which ones are open. */
export function Accordion({ variant = "card", className, ...props }: AccordionProps) {
  return <Base.Root {...props} className={cx("oi-accordion oi-root", className)} data-variant={variant} />;
}

export interface AccordionItemProps extends Omit<Base.Item.Props, "className" | "render" | "title"> {
  /** The question, or the name of the section. Text only: it is a button. */
  title: React.ReactNode;
  /** Before the title. */
  icon?: React.ReactNode;
  /** After the title: a count, a state, a `Badge`. */
  meta?: React.ReactNode;
  /** The heading level of the title, to fit the outline of the page. */
  level?: 2 | 3 | 4 | 5 | 6;
}

/** One section: its title, and the content it opens. Give it a `value`. */
export function AccordionItem({ title, icon, meta, level = 3, children, ...props }: AccordionItemProps) {
  const Heading = `h${level}` as const;
  return (
    <Base.Item {...props} className="oi-accordion-item">
      <Base.Header render={<Heading />} className="oi-accordion-heading">
        <Base.Trigger className="oi-accordion-trigger oi-focus">
          {icon}
          <span className="oi-accordion-title">{title}</span>
          {meta != null && <span className="oi-accordion-meta">{meta}</span>}
          <ChevronDown className="oi-accordion-chevron" aria-hidden />
        </Base.Trigger>
      </Base.Header>
      <Base.Panel className="oi-accordion-panel">
        <div className="oi-accordion-body">{children}</div>
      </Base.Panel>
    </Base.Item>
  );
}
