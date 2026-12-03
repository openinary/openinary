"use client";

/**
 * Settings › Appearance (prototype appearance(), H14): the theme, and how
 * Assets shows files. All of it is this browser's, so both products share it.
 */
import { useHideThumbnails } from "@openinary/ui";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { useHydrated } from "../../../hooks/use-hydrated";
import { cx, I, Sec, Seg } from "../../primitives";
import { Toggle } from "./form";
import { SettingsPage } from "./frame";

/** The view Assets opens on. The assets view reads and writes the same key. */
export const ASSETS_VIEW_KEY = "openinary:media-grid-view";
const VIEW_EVENT = "openinary:media-grid-view-change";
export type AssetsViewMode = "list" | "grid";

export function useDefaultAssetsView(): [AssetsViewMode, (v: AssetsViewMode) => void] {
  const view = useSyncExternalStore(
    (cb) => {
      window.addEventListener(VIEW_EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(VIEW_EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => (window.localStorage.getItem(ASSETS_VIEW_KEY) === "grid" ? "grid" : "list"),
    () => "list" as const,
  );
  return [
    view,
    (v) => {
      window.localStorage.setItem(ASSETS_VIEW_KEY, v);
      window.dispatchEvent(new Event(VIEW_EVENT));
    },
  ];
}

const THEMES = [
  ["light", "Light", "sun"],
  ["dark", "Dark", "moon"],
  ["system", "System", "monitor"],
] as const;

/** The prototype's little window in each theme's colours. */
function Mini({ dark }: { dark?: boolean }) {
  return (
    <div className={cx("sa-mini", dark && "dark")} aria-hidden>
      <div className="sa-mini-side">
        <i className="dot" />
        <i />
        <i />
        <i />
      </div>
      <div className="sa-mini-main">
        <i style={{ width: "45%", height: 6 }} />
        <i style={{ width: "70%" }} />
        <i style={{ width: "58%" }} />
      </div>
    </div>
  );
}

export function AppearanceView() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const [hideThumbs, setHideThumbs] = useHideThumbnails();
  const [view, setView] = useDefaultAssetsView();
  const current = hydrated ? (theme ?? "system") : undefined;

  return (
    <SettingsPage title="Appearance" form className="sa">
      <div className="sa-label" id="sa-mode">
        Mode
      </div>
      <div className="sa-themes" role="radiogroup" aria-labelledby="sa-mode">
        {THEMES.map(([k, label, icon]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={current === k}
            className={cx("sa-theme", current === k && "on")}
            onClick={() => setTheme(k)}
          >
            {k === "system" ? (
              <div style={{ position: "relative" }}>
                <Mini />
                <div className="sa-mini-split">
                  <Mini dark />
                </div>
              </div>
            ) : (
              <Mini dark={k === "dark"} />
            )}
            <div className="sa-theme-l">
              <I n={icon} s="s" />
              {label}
            </div>
          </button>
        ))}
      </div>

      <Sec title="Assets" />
      <div className="card">
        <div className="row" style={{ borderTop: 0 }}>
          <div className="t">
            <b>Hide thumbnails</b>
            <span className="f">
              Show an icon per file type instead of a preview, for speed. The detail panel still shows the full preview.
            </span>
          </div>
          <Toggle label="Hide thumbnails" on={hydrated && hideThumbs} onChange={setHideThumbs} />
        </div>
        <div className="row">
          <div className="t">
            <b>Default assets view</b>
            <span className="f">What Assets opens on.</span>
          </div>
          <Seg
            label="Default assets view"
            options={[
              ["list", "List"],
              ["grid", "Grid"],
            ]}
            value={hydrated ? view : "list"}
            onChange={setView}
          />
        </div>
      </div>
    </SettingsPage>
  );
}
