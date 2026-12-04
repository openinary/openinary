"use client";

/**
 * The list a modal uses to choose an asset or a folder (Pick an image, Move to…):
 * the Assets table's tray and rows (.alist.lv3), so every picker has the same row
 * height, thumbnail and folder icon as the table it picks from.
 */
import { cx, I } from "../primitives";
import { Thumb } from "./thumb";

export function PickList({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="tray nohead alist lv3 pick-list" role="group" aria-label={label}>
      <div className="tb">{children}</div>
    </div>
  );
}

/** A row's lead, as in the Assets table: a folder icon or a square thumbnail. */
export type PickLead = { folder: true } | { back: true } | { src: string; type: "image" | "video" | "file" };

export function PickRow({
  lead,
  children,
  trail,
  selected,
  disabled,
  onClick,
}: {
  lead: PickLead;
  children: React.ReactNode;
  trail?: React.ReactNode;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={cx("tr click pick-row", selected && "sel")} disabled={disabled} onClick={onClick}>
      <span className="as-cell">
        {"src" in lead ? (
          <span className="thumb as-tw">
            <Thumb src={lead.src} type={lead.type} />
          </span>
        ) : (
          <span className="ficon as-fold">
            <I n={"back" in lead ? "left" : "folder"} />
          </span>
        )}
        <span className="trunc">{children}</span>
      </span>
      {trail ?? <span />}
    </button>
  );
}
