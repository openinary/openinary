"use client";

/**
 * The prototype's table() and tableM(): a grey tray, the header on the tray,
 * rows in a white card. On phones (and on tablets for wide tables) each row
 * becomes a list line: an icon, a title, a grey line of details, a value on
 * the right and the row's actions, as `mobile` picks them.
 */
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { Skeleton } from "skullet/react";

import { Btn, cx, Sk } from "../../primitives";
import { useViewport } from "../../viewport";

export type Col<T> = {
  h: React.ReactNode;
  /** One grid track: "120px", "minmax(0,1.4fr)". */
  w: string;
  r?: boolean;
  cell: (row: T, i: number) => React.ReactNode;
  /** The fallback skeleton bar's width while loading, when the table has no `sample`. */
  sk?: number | string;
};

export type MobileRow<T> = {
  icon?: (row: T) => React.ReactNode;
  primary: (row: T) => React.ReactNode;
  sub?: ((row: T) => React.ReactNode)[];
  tr?: (row: T) => React.ReactNode;
  trs?: (row: T) => React.ReactNode;
  act?: (row: T) => React.ReactNode;
};

export function Table<T>({
  cols,
  rows,
  rowKey,
  onRow,
  selected,
  rowClass,
  mobile,
  loading,
  sample,
  id,
  label = "Loading",
  skRows = 3,
  error,
  onRetry,
  empty,
  foot,
  className,
  wideAt = 6,
}: {
  cols: Col<T>[];
  rows: T[] | undefined;
  rowKey: (row: T, i: number) => string;
  onRow?: (row: T) => void;
  selected?: string | null;
  rowClass?: (row: T) => string | undefined;
  mobile?: MobileRow<T>;
  loading?: boolean;
  /** Rows drawn (never shown) under the skeleton while loading: the real markup, measured by skullet. */
  sample?: T[];
  /** skullet's key: remembers the last shape (the real row count) for the next visit. */
  id?: string;
  /** Read to screen readers while loading. */
  label?: string;
  /** Fallback bar rows while loading, when there is no `sample`. */
  skRows?: number;
  error?: string | null;
  onRetry?: () => void;
  empty?: React.ReactNode;
  foot?: React.ReactNode;
  className?: string;
  /** From this many columns, tablets show the list layout too. */
  wideAt?: number;
}) {
  const vp = useViewport();
  const list = loading && sample ? sample : (rows ?? []);
  const grid = cols.map((c) => c.w).join(" ");
  // Narrower than its columns need (a sidebar beside it, a small window): the list layout too.
  // ponytail: 120px per flexible column is a guess, pass a measure per table if one needs more.
  const need = cols.reduce((a, c) => a + (/^\d+px$/.test(c.w) ? parseInt(c.w) : 120), 0) + 16 * (cols.length - 1) + 30;
  const trayRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = trayRef.current;
    if (!mobile || !el) return;
    // 0 while skullet holds it out of the layout: keep the last answer.
    const check = () => el.clientWidth > 0 && setNarrow(el.clientWidth < need);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mobile, need]);
  const asList = !!mobile && (vp === "mobile" || (vp === "tablet" && cols.length >= wideAt) || narrow);

  const body = loading && !sample ? (
    Array.from({ length: skRows }, (_, i) =>
      asList ? (
        <div key={i} className="tr mt" aria-hidden>
          <span className="mt-b">
            <span className="mt-p">
              <Sk w="46%" h={12} />
            </span>
            <span className="mt-m">
              <Sk w="62%" h={10} />
            </span>
          </span>
        </div>
      ) : (
        <div key={i} className="tr" style={{ gridTemplateColumns: grid }} aria-hidden>
          {cols.map((c, k) => (
            <span key={k} className={cx(c.r && "r")} style={{ display: "flex", justifyContent: c.r ? "flex-end" : undefined }}>
              {c.sk !== 0 && <Sk w={c.sk ?? (k === 0 ? "70%" : "55%")} h={11} />}
            </span>
          ))}
        </div>
      ),
    )
  ) : error && !loading ? (
    <div className="empty ws-err">
      <span>{error}</span>
      {onRetry && (
        <Btn v="sm" onClick={onRetry}>
          Try again
        </Btn>
      )}
    </div>
  ) : list.length === 0 ? (
    <div className="empty">{empty ?? "Nothing yet"}</div>
  ) : (
    list.map((row, i) => {
      const key = rowKey(row, i);
      const cls = cx("tr", onRow && "click", selected === key && "sel", rowClass?.(row), asList && "mt");
      const open = onRow
        ? {
            onClick: (e: React.MouseEvent) => {
              // A button, link or menu inside the row does its own thing.
              if ((e.target as HTMLElement).closest("button, a, input, [role=menuitem]")) return;
              onRow(row);
            },
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onRow(row);
              }
            },
            tabIndex: 0,
            role: "button" as const,
          }
        : {};
      if (asList && mobile) {
        const sub = (mobile.sub ?? []).map((f) => f(row)).filter((x) => x != null && x !== false && x !== "");
        const tr = mobile.tr?.(row);
        const trs = mobile.trs?.(row);
        const act = mobile.act?.(row);
        const icon = mobile.icon?.(row);
        return (
          <div key={key} className={cls} {...open}>
            {icon && <span className="mt-i">{icon}</span>}
            <span className="mt-b">
              <span className="mt-p">
                <span className="mt-pt">{mobile.primary(row)}</span>
              </span>
              {sub.length > 0 && (
                <span className="mt-m">
                  {sub.map((s, k) => (
                    <Fragment key={k}>
                      {k > 0 && <span className="msep">·</span>}
                      <span className="mc">{typeof s === "string" ? <span>{s}</span> : s}</span>
                    </Fragment>
                  ))}
                </span>
              )}
            </span>
            {(tr || trs) && (
              <span className="mt-r">
                {tr && <span className="mt-rv">{tr}</span>}
                {trs && <span className="mt-rs">{trs}</span>}
              </span>
            )}
            {act && <span className="mt-t">{act}</span>}
          </div>
        );
      }
      return (
        <div key={key} className={cls} style={{ gridTemplateColumns: grid }} {...open}>
          {cols.map((c, k) => (
            <span key={k} className={cx("ws-cell", c.r && "r")}>
              {c.cell(row, i)}
            </span>
          ))}
        </div>
      );
    })
  );

  return (
    <Skeleton loading={!!loading} id={id && (asList ? `${id}-list` : id)} label={label}>
    <div ref={trayRef} className={cx("tray", asList && "nohead mtab", className)}>
      {!asList && (
        <div className="th" style={{ gridTemplateColumns: grid }}>
          {cols.map((c, k) => (
            <span key={k} className={cx(c.r && "r")}>
              {c.h}
            </span>
          ))}
        </div>
      )}
      <div className="tb">{body}</div>
      {!loading && !error && list.length > 0 && foot}
    </div>
    </Skeleton>
  );
}
