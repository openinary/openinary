"use client";

import { useState } from "react";

import { I, useHydrated } from "@openinary/dashboard";

const KEY = "notice:release-0.11";

/** The 0.11 announcement above the sidebar's footer, until dismissed. */
export function ReleaseNotice() {
  const hydrated = useHydrated();
  const [hidden, setHidden] = useState(false);
  // Client-only: the dismissal lives in localStorage.
  if (!hydrated || hidden || localStorage.getItem(KEY)) return null;
  return (
    <div className="notice v31-in">
      <div style={{ display: "flex", alignItems: "center" }}>
        <b>Openinary 0.11 is here</b>
        <button
          type="button"
          className="iconbtn"
          aria-label="Dismiss"
          style={{ marginLeft: "auto", width: 20, height: 20 }}
          onClick={() => {
            localStorage.setItem(KEY, "1");
            setHidden(true);
          }}
        >
          <I n="x" s="xs" />
        </button>
      </div>
      <div className="q" style={{ marginTop: 3 }}>
        A new dashboard, teams, buckets in your own storage and MCP.
      </div>
    </div>
  );
}
