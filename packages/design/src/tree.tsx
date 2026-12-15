"use client";

import { AudioLines, ChevronRight, FileCode2, File as FileGlyph, Film, Folder, Image as ImageGlyph } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { cx } from "./cx";
import { fileKind } from "./file-kind";
import { MiddleTruncation } from "./middle-truncation";

const ICONS = { image: ImageGlyph, video: Film, audio: AudioLines, code: FileCode2, file: FileGlyph };

export interface FileIconProps {
  /** The file name, with its extension. */
  name: string;
}

/** The icon of a file, by its extension, in the color of its kind. */
export function FileIcon({ name }: FileIconProps) {
  const kind = fileKind(name);
  const Icon = ICONS[kind];
  return <Icon className="oi-file-icon" data-kind={kind} aria-hidden />;
}

interface Tools {
  selected: string | null;
  expanded: string[];
  select: (value: string) => void;
  toggle: (value: string, open: boolean) => void;
}

const TreeContext = createContext<Tools | null>(null);
const LevelContext = createContext(1);

const ITEM = '[role="treeitem"]';
const valueOf = (item: Element) => (item as HTMLElement).dataset.value ?? "";
const isFolder = (item: Element) => item.hasAttribute("aria-expanded");
const isOpen = (item: Element) => item.getAttribute("aria-expanded") === "true";
const isDisabled = (item: Element) => item.getAttribute("aria-disabled") === "true";

export interface TreeProps extends Omit<React.ComponentProps<"ul">, "className" | "onSelect"> {
  /** The name of the tree for screen readers: "Folders of Marketing assets". */
  "aria-label": string;
  /** The `value` of the chosen item, when the page holds it. `null` for none. */
  selected?: string | null;
  /** The item chosen first, when the tree holds it. */
  defaultSelected?: string;
  /** An item was chosen: show it, or go to it. */
  onSelectedChange?: (value: string) => void;
  /** The `value`s of the open folders, when the page holds them. */
  expanded?: string[];
  /** The folders that start open. */
  defaultExpanded?: string[];
  /** A folder was opened or closed. Receives every open one. */
  onExpandedChange?: (values: string[]) => void;
  /** `TreeItem`s. */
  children: React.ReactNode;
  /** Width, margin and position only. */
  className?: string;
}

/** Folders that open in place, and files. One stop for Tab, arrows inside. */
export function Tree({ selected, defaultSelected, onSelectedChange, expanded, defaultExpanded = [], onExpandedChange, className, children, ...props }: TreeProps) {
  const root = useRef<HTMLUListElement>(null);
  const [ownSelected, setOwnSelected] = useState<string | null>(defaultSelected ?? null);
  const [ownExpanded, setOwnExpanded] = useState(defaultExpanded);
  const current = selected === undefined ? ownSelected : selected;
  const open = expanded ?? ownExpanded;
  const last = useRef<string | null>(null);
  const typed = useRef({ text: "", at: 0 });

  const items = () => [...(root.current?.querySelectorAll<HTMLElement>(ITEM) ?? [])];

  // Tab stops once: where the keyboard was, else the selection, else the top.
  // On every render, because a folder that closes takes its items away.
  const setStop = () => {
    const all = items();
    const stop = all.find((i) => valueOf(i) === last.current) ?? all.find((i) => valueOf(i) === current) ?? all[0];
    for (const item of all) item.tabIndex = item === stop ? 0 : -1;
  };
  useEffect(setStop);

  const focus = (item: HTMLElement | null | undefined) => item?.focus();

  const tools: Tools = {
    selected: current,
    expanded: open,
    select: (value) => {
      setOwnSelected(value);
      onSelectedChange?.(value);
    },
    toggle: (value, next) => {
      // Closing a folder from outside it: the focus does not vanish with its items.
      const item = items().find((i) => valueOf(i) === value);
      if (!next && item && item !== document.activeElement && item.contains(document.activeElement)) item.focus();
      const values = next ? [...open, value] : open.filter((v) => v !== value);
      setOwnExpanded(values);
      onExpandedChange?.(values);
    },
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const item = (event.target as Element).closest<HTMLElement>(ITEM);
    if (!item || event.metaKey || event.ctrlKey || event.altKey) return;
    const all = items();
    const at = all.indexOf(item);
    const rtl = getComputedStyle(item).direction === "rtl";
    const key = rtl ? ({ ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" }[event.key] ?? event.key) : event.key;

    if (key === "ArrowDown") focus(all[at + 1]);
    else if (key === "ArrowUp") focus(all[at - 1]);
    else if (key === "Home") focus(all[0]);
    else if (key === "End") focus(all.at(-1));
    else if (key === "ArrowRight") {
      if (isFolder(item) && !isOpen(item) && !isDisabled(item)) tools.toggle(valueOf(item), true);
      else if (isOpen(item)) focus(item.querySelector<HTMLElement>(ITEM));
    } else if (key === "ArrowLeft") {
      if (isOpen(item) && !isDisabled(item)) tools.toggle(valueOf(item), false);
      else focus(item.parentElement?.closest<HTMLElement>(ITEM));
    } else if (key === "Enter" || (key === " " && Date.now() - typed.current.at > 500)) {
      item.querySelector<HTMLElement>(".oi-tree-row")?.click();
    } else if (key === "*") {
      const level = item.getAttribute("aria-level");
      const closed = [...(item.parentElement?.children ?? [])].filter((i) => i.getAttribute("aria-level") === level && isFolder(i) && !isOpen(i) && !isDisabled(i));
      const values = [...open, ...closed.map(valueOf)];
      setOwnExpanded(values);
      onExpandedChange?.(values);
    } else if (key.length === 1) {
      // Typing goes to the next name that starts like it. The same letter again: the one after.
      const now = Date.now();
      const text = (now - typed.current.at > 500 ? "" : typed.current.text) + key.toLowerCase();
      typed.current = { text, at: now };
      const from = text.length === 1 ? at + 1 : at;
      focus([...all.slice(from), ...all.slice(0, from)].find((i) => i.dataset.label?.toLowerCase().startsWith(text)));
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <TreeContext.Provider value={tools}>
      <ul
        {...props}
        ref={root}
        role="tree"
        className={cx("oi-tree oi-root", className)}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          last.current = valueOf(event.target);
          setStop();
        }}
      >
        {children}
      </ul>
    </TreeContext.Provider>
  );
}

export interface TreeItemProps {
  /** What the tree calls it: a path is unique, a name often is not. */
  value: string;
  /** The name, as plain text. A long one loses its middle. */
  label: string;
  /** Before the name. Without it: a folder when there are `children`, else the icon of the extension. */
  icon?: React.ReactNode;
  /** At the end of the row: a count, a size, a `Badge`. */
  end?: React.ReactNode;
  /** Seen and reached by the keyboard, but nothing happens. */
  disabled?: boolean;
  /** What is in the folder: more `TreeItem`s. An empty list is an empty folder; leave it out for a file. */
  children?: React.ReactNode;
}

/** A folder or a file. */
export function TreeItem({ value, label, icon, end, disabled, children }: TreeItemProps) {
  const tree = useContext(TreeContext);
  const level = useContext(LevelContext);
  if (!tree) throw new Error("<TreeItem> goes in a <Tree>");
  const folder = children !== undefined;
  const open = folder && tree.expanded.includes(value);
  const selected = tree.selected === value;

  return (
    <li
      role="treeitem"
      className="oi-tree-item"
      aria-label={label}
      aria-level={level}
      aria-selected={selected}
      aria-expanded={folder ? open : undefined}
      aria-disabled={disabled || undefined}
      data-value={value}
      data-label={label}
      tabIndex={-1}
      style={{ "--_level": level - 1 } as React.CSSProperties}
    >
      <div
        className="oi-tree-row"
        onClick={() => {
          if (disabled) return;
          // The first click on an open folder shows it, the next one closes it.
          if (folder && (!open || selected)) tree.toggle(value, !open);
          if (!selected) tree.select(value);
        }}
      >
        <span
          className="oi-tree-chevron"
          onClick={(event) => {
            if (!folder || disabled) return;
            event.stopPropagation();
            tree.toggle(value, !open);
          }}
        >
          {folder && <ChevronRight className="oi-flip" />}
        </span>
        {icon ?? (folder ? <Folder className="oi-file-icon" data-kind="folder" aria-hidden /> : <FileIcon name={label} />)}
        <MiddleTruncation className="oi-tree-label">{label}</MiddleTruncation>
        {end != null && <span className="oi-tree-end">{end}</span>}
      </div>
      {open && (
        <LevelContext.Provider value={level + 1}>
          <ul role="group" className="oi-tree-group">
            {children}
          </ul>
        </LevelContext.Provider>
      )}
    </li>
  );
}
