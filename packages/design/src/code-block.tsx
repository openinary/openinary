"use client";

import { Tabs } from "@base-ui/react/tabs";
import { ChevronDown, TextWrap } from "lucide-react";
import { Fragment, useId, useState } from "react";
import { Button } from "./button";
import { type CodeLines, markHtml, markOf } from "./code-lines";
import { CopyButton } from "./copy";
import { cx } from "./cx";

export interface CodeSource {
  /** The plain text: what is shown, and what Copy copies. Leave the `$` of a shell out. */
  code: string;
  /** The same code colored by a highlighter on your server, as Shiki's `codeToHtml` returns it. Inserted as is: never pass HTML you did not make. */
  html?: string;
  /** The same code as React elements, when your highlighter returns those instead of `html`. */
  children?: React.ReactNode;
  /** Numbers the lines. For code the text refers to, or longer than a screen. */
  lineNumbers?: boolean;
  /** Lines to point at, from 1: `{ marked: [2] }`, or `{ added: [3], removed: [2] }` for a diff. */
  lines?: CodeLines;
  /** Long lines: they scroll (`never`), they wrap (`always`), or a button in the header lets the reader choose (`toggle`). */
  wrap?: "never" | "always" | "toggle";
  /** Shows this many lines, then a button for the rest. */
  collapseAfter?: number;
}

function Code({ code, html, children, lineNumbers, lines, wrapped, collapseAfter, label }: CodeSource & { wrapped: boolean; label: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const rows = code.replace(/\n$/, "").split("\n");
  // Not worth a button for one or two more lines.
  const folds = collapseAfter != null && rows.length > collapseAfter + 2;
  return (
    <>
      <div
        id={id}
        className="oi-code-scroll oi-focus"
        // Focusable: the arrows scroll long lines. Code reads left to right everywhere.
        tabIndex={0}
        role="group"
        aria-label={label}
        dir="ltr"
        data-wrap={wrapped ? "" : undefined}
        data-numbers={lineNumbers ? "" : undefined}
        data-diff={lines?.added || lines?.removed ? "" : undefined}
        data-folded={folds && !open ? "" : undefined}
        style={{ "--_digits": String(rows.length).length, "--_lines": collapseAfter } as React.CSSProperties}
      >
        {html != null ? (
          // The highlighter's own output, made on our server: see the `html` prop.
          // nosemgrep: typescript.react.security.audit.react-dangerouslysetinnerhtml.react-dangerouslysetinnerhtml
          <div dangerouslySetInnerHTML={{ __html: markHtml(html, lines) }} />
        ) : (
          <pre>
            <code>
              {children ??
                rows.map((row, i) => (
                  <Fragment key={i}>
                    <span className="line" data-mark={markOf(lines, i + 1)}>
                      {row}
                    </span>
                    {i < rows.length - 1 && "\n"}
                  </Fragment>
                ))}
            </code>
          </pre>
        )}
      </div>
      {folds && (
        <button type="button" className="oi-code-more oi-focus" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {open ? "Show fewer lines" : `Show all ${rows.length} lines`}
          <ChevronDown />
        </button>
      )}
    </>
  );
}

function Actions({ code, toggle, wrapped, setWrapped }: { code: string; toggle: boolean; wrapped: boolean; setWrapped: (wrapped: boolean) => void }) {
  return (
    <span className="oi-code-actions">
      {toggle && (
        <Button variant="ghost" size="small" icon={<TextWrap />} aria-label="Wrap long lines" active={wrapped} aria-pressed={wrapped} onClick={() => setWrapped(!wrapped)} />
      )}
      <CopyButton text={code} label="Copy code" />
    </span>
  );
}

export interface CodeBlockProps extends CodeSource {
  /** The file the code goes in, or what it is: `openinary.config.ts`, `Response`. */
  title?: string;
  /** The language, as people write it: `TypeScript`. A label: it does not color anything. */
  language?: string;
  /** Width, margin and position only. */
  className?: string;
}

/** Code to read and copy. It does not highlight: give it the HTML of your highlighter, or plain text. */
export function CodeBlock({ title, language, wrap = "never", className, ...source }: CodeBlockProps) {
  const [wrapped, setWrapped] = useState(wrap === "always");
  const actions = <Actions code={source.code} toggle={wrap === "toggle"} wrapped={wrapped} setWrapped={setWrapped} />;
  const head = title != null || language != null;
  return (
    <div className={cx("oi-code oi-root", className)} data-bare={head ? undefined : ""}>
      {head && (
        <div className="oi-code-head">
          {title != null && (
            <span className="oi-code-title oi-truncate" title={title}>
              {title}
            </span>
          )}
          {language != null && <span className="oi-code-language">{language}</span>}
          {actions}
        </div>
      )}
      <Code {...source} wrapped={wrap === "always" || wrapped} label={title ?? (language ? `${language} code` : "Code")} />
      {!head && actions}
    </div>
  );
}

export interface CodeBlockGroupProps {
  /** One tab each: a `label`, then what a `CodeBlock` takes. */
  items: (CodeSource & { /** The tab: `npm`, `TypeScript`. Unique in the group. */ label: string })[];
  /** What the tabs choose, for screen readers: "Package manager". */
  label: string;
  /** The label of the open tab, when the page holds it: to switch every group at once. */
  value?: string;
  /** The label of the tab that is open first. The first one without it. */
  defaultValue?: string;
  /** A tab was opened. */
  onValueChange?: (value: string) => void;
  /** Width, margin and position only. */
  className?: string;
}

/** The same thing in several languages, one tab each. Copy copies the open one. */
export function CodeBlockGroup({ items, label, value, defaultValue, onValueChange, className }: CodeBlockGroupProps) {
  const [own, setOwn] = useState(defaultValue ?? items[0]?.label);
  const [wrapped, setWrapped] = useState(false);
  const current = items.find((i) => i.label === (value ?? own)) ?? items[0];
  if (!current) return null;
  const wraps = (item: CodeSource) => item.wrap === "always" || (item.wrap === "toggle" && wrapped);
  return (
    <Tabs.Root
      className={cx("oi-code oi-root", className)}
      value={current.label}
      onValueChange={(next: string) => {
        setOwn(next);
        onValueChange?.(next);
      }}
    >
      <div className="oi-code-head">
        <Tabs.List className="oi-code-tabs" aria-label={label} activateOnFocus>
          {items.map((item) => (
            <Tabs.Tab key={item.label} value={item.label} className="oi-code-tab oi-focus">
              {item.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        <Actions code={current.code} toggle={current.wrap === "toggle"} wrapped={wrapped} setWrapped={setWrapped} />
      </div>
      {items.map(({ label: tab, ...source }) => (
        // The code inside takes the focus already.
        <Tabs.Panel key={tab} value={tab} tabIndex={-1} className="oi-code-panel">
          <Code {...source} wrapped={wraps(source)} label={`${tab} code`} />
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}
