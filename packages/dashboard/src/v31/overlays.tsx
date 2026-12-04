"use client";

/**
 * Menus and modals in the prototype's markup: a .menu pop-over and an
 * .overlay > .modal on desktop and tablet, bottom sheets on mobile
 * (.psheet with .pmenu, .msheet with .modal). Radix gives focus handling,
 * keyboard navigation and dismissal; v31.css gives the look.
 */
import { DropdownMenu, Dialog } from "radix-ui";
import { cloneElement, createContext, useContext, useEffect, useRef, useState } from "react";

import { Btn, cx, I, useSlide } from "./primitives";
import { Drawer, useSheetClose } from "./sheet";
import { useViewport } from "./viewport";

const AsSheet = createContext(false);

export function Menu({
  trigger,
  title,
  align = "end",
  side = "bottom",
  width,
  open: openProp,
  onOpenChange,
  className,
  children,
}: {
  /** One element: it receives the open handlers (asChild). */
  trigger: React.ReactElement;
  /** Mobile sheet heading (.pst): what the menu acts on. */
  title?: React.ReactNode;
  align?: "start" | "end" | "center";
  side?: "top" | "bottom" | "left" | "right";
  width?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const vp = useViewport();
  const [own, setOwn] = useState(false);
  const open = openProp ?? own;
  const setOpen = (o: boolean) => {
    setOwn(o);
    onOpenChange?.(o);
  };

  if (vp === "mobile") {
    return (
      <>
        {cloneElement(trigger as React.ReactElement<React.HTMLAttributes<HTMLElement>>, {
          "aria-haspopup": "menu",
          "aria-expanded": open,
          onClick: () => setOpen(true),
        })}
        {open && (
          <Drawer cls="psheet" z={75} onClose={() => setOpen(false)}>
            {title && <div className="pst">{title}</div>}
            <AsSheet.Provider value={true}>
              <div className="pmenu">{children}</div>
            </AsSheet.Provider>
          </Drawer>
        )}
      </>
    );
  }

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          side={side}
          sideOffset={4}
          collisionPadding={8}
          className={cx("menu", "v31-pop", className)}
          style={{ position: "relative", ...(width ? { width, minWidth: width } : null) }}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function MenuItem({
  icon,
  children,
  onSelect,
  danger,
  dim,
  checked,
  kbd,
  disabled,
  href,
  external,
  keepOpen,
}: {
  icon?: string | React.ReactNode;
  children: React.ReactNode;
  onSelect?: () => void;
  danger?: boolean;
  dim?: boolean;
  checked?: boolean;
  kbd?: string;
  disabled?: boolean;
  /** Rendered as a link. */
  href?: string;
  external?: boolean;
  keepOpen?: boolean;
}) {
  const sheet = useContext(AsSheet);
  const closeSheet = useSheetClose();
  const cls = cx("mi", danger && "danger", dim && "dim", checked && "on");
  const inner = (
    <>
      {typeof icon === "string" ? <I n={icon} /> : icon}
      <span className="trunc" style={{ flex: "1 1 auto", minWidth: 0 }}>
        {children}
      </span>
      {kbd && <span className="kb">{kbd}</span>}
      {checked && (
        <span className="ck">
          <I n="check" s="s" />
        </span>
      )}
    </>
  );

  if (sheet) {
    const run = () => {
      onSelect?.();
      if (!keepOpen) closeSheet?.();
    };
    return href ? (
      <a className={cls} href={href} target={external ? "_blank" : undefined} rel="noreferrer" onClick={run}>
        {inner}
      </a>
    ) : (
      <button type="button" className={cls} disabled={disabled} onClick={run}>
        {inner}
      </button>
    );
  }
  return (
    <DropdownMenu.Item
      className={cls}
      disabled={disabled}
      asChild={!!href}
      onSelect={(e) => {
        if (keepOpen) e.preventDefault();
        onSelect?.();
      }}
    >
      {href ? (
        <a href={href} target={external ? "_blank" : undefined} rel="noreferrer">
          {inner}
        </a>
      ) : (
        inner
      )}
    </DropdownMenu.Item>
  );
}

export function MenuSep() {
  return useContext(AsSheet) ? <hr /> : <DropdownMenu.Separator asChild><hr /></DropdownMenu.Separator>;
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="mh">{children}</div>;
}

/** Anything else in a menu (a search field, a note): kept out of keyboard roving. */
export function MenuSlot({ children }: { children: React.ReactNode }) {
  return (
    <div
      onKeyDown={(e) => {
        // Typing stays in the field; ArrowDown hands over to the menu's items.
        if (e.key === "ArrowDown") {
          e.preventDefault();
          e.currentTarget.closest('[role="menu"], .pmenu')?.querySelector<HTMLElement>('[role="menuitem"], .mi:not(div)')?.focus();
          return;
        }
        if (e.key !== "Escape") e.stopPropagation();
      }}
    >
      {children}
    </div>
  );
}

/** A filter field at the top of a menu: focused on open (not on phones, where it would raise the keyboard). */
export function MenuSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const mobile = useViewport() === "mobile";
  useEffect(() => {
    if (mobile) return;
    const id = requestAnimationFrame(() => ref.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [mobile]);
  return (
    <MenuSlot>
      <label className="searchf" style={{ margin: "2px 2px 6px" }}>
        <I n="search" s="s" />
        <input
          ref={ref}
          className="v31-bare"
          placeholder={placeholder}
          aria-label={placeholder.replace(/…$/, "")}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </MenuSlot>
  );
}

/** A segmented choice inside a menu row (the account menu's Theme): arrow keys reach it. */
export function MenuSeg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: readonly (readonly [T, string, string])[];
  onChange: (v: T) => void;
}) {
  const sheet = useContext(AsSheet);
  // Radix already moves focus between the radio items in a menu.
  const ref = useSlide<HTMLSpanElement>(sheet);
  const btns = options.map(([v, icon, name]) =>
    sheet ? (
      <button key={v} type="button" role="radio" aria-checked={v === value} aria-label={name} className={cx(v === value && "on")} onClick={() => onChange(v)}>
        <I n={icon} s="xs" />
      </button>
    ) : (
      <DropdownMenu.RadioItem key={v} value={v} asChild onSelect={(e) => e.preventDefault()}>
        <button type="button" aria-label={name} className={cx(v === value && "on")}>
          <I n={icon} s="xs" />
        </button>
      </DropdownMenu.RadioItem>
    ),
  );
  return (
    <div className="mi mi-static" style={{ cursor: "default" }}>
      <I n="sun" />
      {label}
      {sheet ? (
        <span ref={ref} className="seg" role="radiogroup" aria-label={label} style={{ marginLeft: "auto" }}>
          <span className="seg-ind" aria-hidden />
          {btns}
        </span>
      ) : (
        <DropdownMenu.RadioGroup asChild value={value} onValueChange={(v) => onChange(v as T)}>
          <span ref={ref} className="seg" aria-label={label} style={{ marginLeft: "auto" }}>
            <span className="seg-ind" aria-hidden />
            {btns}
          </span>
        </DropdownMenu.RadioGroup>
      )}
    </div>
  );
}

export function Modal({
  open,
  onOpenChange,
  title,
  desc,
  icon,
  width = 460,
  foot,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  desc?: React.ReactNode;
  icon?: React.ReactNode;
  width?: number;
  foot?: React.ReactNode;
  children: React.ReactNode;
}) {
  const vp = useViewport();

  if (vp === "mobile") {
    if (!open) return null;
    return (
      <Drawer cls="msheet" z={72} onClose={() => onOpenChange(false)} label={typeof title === "string" ? title : undefined}>
        <ModalBody title={title} desc={desc} icon={icon} foot={foot} onClose={() => onOpenChange(false)} sheet>
          {children}
        </ModalBody>
      </Drawer>
    );
  }
  return (
    // Radix keeps the overlay mounted while its data-state=closed animation plays.
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay">
          <Dialog.Content
            className="modal"
            style={{ width }}
            aria-describedby={undefined}
            // The first field rather than the close button, so typing starts at once.
            onOpenAutoFocus={(e) => {
              const field = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(
                "input:not([type=hidden]):not([disabled]), textarea:not([disabled])",
              );
              if (field) {
                e.preventDefault();
                field.focus();
              }
            }}
          >
            <ModalBody title={title} desc={desc} icon={icon} foot={foot} onClose={() => onOpenChange(false)}>
              {children}
            </ModalBody>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ModalBody({
  title,
  desc,
  icon,
  foot,
  onClose,
  sheet,
  children,
}: {
  title: React.ReactNode;
  desc?: React.ReactNode;
  icon?: React.ReactNode;
  foot?: React.ReactNode;
  onClose: () => void;
  sheet?: boolean;
  children: React.ReactNode;
}) {
  const closeSheet = useSheetClose();
  const Title = sheet ? "h2" : Dialog.Title;
  const body = (
    <>
      <div className="mh">
        {icon}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Title>{title}</Title>
          {desc && <p>{desc}</p>}
        </div>
        <Btn v="ic ghost" aria-label="Close" onClick={() => (closeSheet ? closeSheet() : onClose())}>
          <I n="x" s="s" />
        </Btn>
      </div>
      <div className="mb">{children}</div>
      {foot && <div className="mf">{foot}</div>}
    </>
  );
  return sheet ? <div className="modal">{body}</div> : body;
}
