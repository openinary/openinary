"use client";

import { Autocomplete as Base } from "@base-ui/react/autocomplete";
import { Dialog } from "@base-ui/react/dialog";
import { Search } from "lucide-react";
import { cx } from "./cx";
import { Spinner } from "./spinner";

export interface CommandItem {
  /** Unique in the whole list. */
  id: string;
  /** What it does or where it goes: "Upload files", "hero-banner.jpg". */
  label: string;
  /** Before the label. */
  icon?: React.ReactNode;
  /** After the label, in gray: a path, a bucket, a size. */
  hint?: string;
  /** A `<Kbd>` at the end of the row. It binds nothing. */
  shortcut?: React.ReactNode;
  /** Other words that find it. */
  keywords?: string[];
  disabled?: boolean;
  /** Where it goes: the row is a link. */
  href?: string;
  /** Runs once the palette has closed. */
  onSelect?: () => void;
}

export interface CommandGroup {
  /** The name above the rows. */
  label: string;
  items: CommandItem[];
}

export interface CommandProps {
  /** Whether the palette is open. Bind the key that opens it yourself. */
  open: boolean;
  /** Called with `false` by Escape, a click outside and a choice. */
  onOpenChange: (open: boolean) => void;
  /** The rows, in groups. An empty group is hidden. */
  groups: CommandGroup[];
  /** The text of the empty field. It also names the palette. */
  placeholder?: string;
  /** Called with what is typed, and with an empty string once the palette has closed. Use it to search on a server. */
  onQueryChange?: (query: string) => void;
  /** Set to `false` when `groups` already holds the answer of a server. */
  filter?: boolean;
  /** A search is running. The rows stay until the new ones are there. */
  loading?: boolean;
  /** What to say when nothing matches. */
  empty?: React.ReactNode;
  className?: string;
}

const searchable = (item: CommandItem) => [item.label, item.hint, ...(item.keywords ?? [])].filter(Boolean).join(" ");

/** A search field over a list of actions and places, in a dialog. */
export function Command({
  open,
  onOpenChange,
  groups,
  placeholder = "Type a command or search...",
  onQueryChange,
  filter = true,
  loading = false,
  empty = "No results found.",
  className,
}: CommandProps) {
  const { contains } = Base.useFilter();
  return (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) onQueryChange?.("");
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="oi-backdrop" forceRender />
        <Dialog.Viewport className="oi-viewport oi-command-viewport">
          <Dialog.Popup className={cx("oi-command oi-root", className)} aria-label={placeholder}>
            <Base.Root
              inline
              open
              autoHighlight="always"
              keepHighlight
              items={groups.filter((g) => g.items.length)}
              itemToStringValue={(item: CommandItem) => item.label}
              // Every word has to be there, in any order: "bucket new" finds "New bucket".
              filter={filter ? (item: CommandItem, query) => query.split(/\s+/).every((word) => contains(item, word, searchable)) : null}
              onValueChange={(query, details) => {
                // A choice writes its label in the field, which is about to go.
                if (details.reason !== "item-press") onQueryChange?.(query);
              }}
            >
              <div className="oi-command-search">
                <span className="oi-command-search-icon">{loading ? <Spinner label={null} size={16} /> : <Search />}</span>
                <Base.Input className="oi-command-input" placeholder={placeholder} aria-label={placeholder} />
              </div>
              {/* Escape and a press outside close it. A screen reader on a phone has neither. */}
              <Dialog.Close className="oi-sr-only">Close</Dialog.Close>
              <Base.Status className="oi-sr-only">{loading ? "Searching" : <Count />}</Base.Status>
              <div className="oi-command-scroll">
                <Base.Empty>{!loading && <div className="oi-command-empty">{empty}</div>}</Base.Empty>
                <Base.List className="oi-command-list">
                  {(group: CommandGroup) => (
                    <Base.Group key={group.label} items={group.items} className="oi-command-group">
                      <Base.GroupLabel className="oi-group-label">{group.label}</Base.GroupLabel>
                      <Base.Collection>
                        {(item: CommandItem) => (
                          <Base.Item
                            key={item.id}
                            value={item}
                            disabled={item.disabled}
                            className="oi-row"
                            render={item.href ? <a href={item.href} /> : undefined}
                            onClick={() => {
                              onOpenChange(false);
                              item.onSelect?.();
                            }}
                          >
                            {item.icon}
                            <span className="oi-row-label">
                              {item.label}
                              {item.hint && <span className="oi-command-hint">{item.hint}</span>}
                            </span>
                            {item.shortcut}
                          </Base.Item>
                        )}
                      </Base.Collection>
                    </Base.Group>
                  )}
                </Base.List>
              </div>
            </Base.Root>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** How many rows are left, for screen readers. */
function Count() {
  const n = Base.useFilteredItems<CommandGroup>().reduce((sum, g) => sum + g.items.length, 0);
  return n === 1 ? "1 result" : `${n} results`;
}
