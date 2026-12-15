import "./server";
import "@fontsource-variable/inter";
import "@fontsource/geist-mono";
import "../index.css";

import { invalidateStorage } from "@openinary/ui";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";

import { router } from "@/router";
import { orpc, queryClient } from "@/utils/orpc";
import { makeFolder, relocate, remove } from "./server";
import { SignupPopup } from "./signup";
import { called, record } from "./workspace";

/**
 * What the page around the demo can ask of it: the marketing site's agent
 * window acts on the same workspace the visitor is looking at.
 */
export type DemoStep =
  | { do: "open"; href: string; press?: string[]; fill?: [label: string, value: string][] }
  | { do: "folder"; path: string }
  | { do: "move"; path: string; to: string }
  | { do: "rename"; path: string; to: string }
  | { do: "delete"; path: string }
  | { do: "read"; tool: string; path: string };

const agent = { name: "Claude Code", kind: "agent" } as const;
const frame = () => new Promise((r) => setTimeout(r, 50));

/** Presses and fills the page's own controls once they are there: the playground keeps its settings to itself. */
async function drive(press: string[] = [], fill: [string, string][] = []) {
  // 60 tries of 50 ms, then the page is left as it opened.
  for (let i = 0; i < 60; i++) {
    const root = document.querySelector(".page");
    const buttons = press.map((t) => [...(root?.querySelectorAll("button") ?? [])].find((b) => b.textContent?.trim() === t));
    const inputs = fill.map(([label]) => root?.querySelector<HTMLInputElement>(`input[aria-label^="${label}"]:not(:disabled)`));
    if (root && [...buttons, ...inputs].every(Boolean)) {
      for (const b of buttons) b!.click();
      for (const [n, input] of inputs.entries()) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, fill[n]![1]);
        input!.dispatchEvent(new Event("input", { bubbles: true }));
        await frame();
        input!.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        await frame();
      }
      return;
    }
    await frame();
  }
}

async function run(steps: DemoStep[]) {
  for (const s of steps) {
    if (s.do === "open") {
      await router.navigate({ href: s.href });
      await drive(s.press, s.fill);
      continue;
    }
    if (s.do === "read") called(s.tool, s.path);
    else if (s.do === "folder") {
      makeFolder(s.path);
      called("create_folder", s.path);
      record(agent, "folder.create", s.path);
    } else if (s.do === "delete") {
      remove(s.path);
      called("delete", s.path);
      record(agent, "delete", s.path);
    } else {
      relocate(s.path, s.to);
      called(s.do, s.to);
      record(agent, s.do, s.to);
    }
    await Promise.all([invalidateStorage(queryClient), queryClient.invalidateQueries({ queryKey: orpc.home.key() }), queryClient.invalidateQueries({ queryKey: orpc.mcp.key() })]);
  }
}

declare global {
  interface Window {
    openinaryDemo?: { run: typeof run };
  }
}

// In memory, so the visitor's back button still belongs to the page around the demo.
const start = location.hash.slice(1) || "/";
router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [start] }) });
// A few screens read the query from the address itself: keep it there too.
const query = (search: string) => history.replaceState(null, "", location.pathname + search + location.hash);
query(new URL(start, location.origin).search);
router.subscribe("onBeforeNavigate", (e) => query(e.toLocation.searchStr));
// A plain link to a page of the app would load that address from the site around the demo, where it is a 404.
// On the way down: some menus stop the click on its way up. The router's own links see it handled and stay put.
addEventListener(
  "click",
  (e) => {
    const a = (e.target as Element | null)?.closest?.("a");
    if (!a || e.defaultPrevented || a.hasAttribute("download") || a.origin !== location.origin) return;
    e.preventDefault();
    void router.navigate({ href: a.pathname + a.search });
  },
  true,
);
// The grid shows the photos, and the "0.11 is here" card would be about the wrong thing.
for (const [key, value] of [["openinary:media-grid-view", "grid"], ["notice:release-0.11", "1"]] as const) if (!localStorage.getItem(key)) localStorage.setItem(key, value);

// Until the visitor clicks into it, the wheel belongs to the page around the demo: scrolling past never gets stuck.
let inside = parent === window;
addEventListener("pointerdown", () => (inside = true));
if (parent !== window) document.documentElement.addEventListener("pointerleave", () => (inside = false));
addEventListener(
  "wheel",
  (e) => {
    if (inside || e.ctrlKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // The site scrolls itself smoothly when that is on, and takes the event; else move it here.
    const { deltaX, deltaY, deltaMode } = e;
    const Wheel = (parent as typeof window).WheelEvent;
    if (parent.document.documentElement.dispatchEvent(new Wheel("wheel", { deltaX, deltaY, deltaMode, bubbles: true, cancelable: true }))) parent.scrollBy(0, deltaY);
  },
  { passive: false, capture: true },
);

createRoot(document.getElementById("root")!).render(
  <>
    <RouterProvider router={router} />
    <SignupPopup />
  </>,
);
window.openinaryDemo = { run };
// The page around the demo keeps its tabs on the screen the visitor is looking at.
router.subscribe("onResolved", (e) => parent.postMessage({ type: "openinary-demo:path", path: e.toLocation.pathname }, location.origin));
parent.postMessage("openinary-demo:ready", location.origin);
