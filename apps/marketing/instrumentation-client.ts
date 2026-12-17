import { POSTHOG } from "@openinary/site";
import posthog from "posthog-js";

import { drawnVersion, exposure, heatmapUrl, HOME_FLAG, previewCookie } from "@/lib/homepage-test";

const preview = previewCookie(new URL(location.href), document.cookie);
if (preview) document.cookie = preview;

posthog.init(POSTHOG.key, {
  api_host: POSTHOG.apiHost,
  ui_host: POSTHOG.uiHost,
  defaults: POSTHOG.defaults,
  // Every event says which homepage this browser was drawn. The site draws it,
  // not PostHog, so any value the SDK has for the flag is replaced.
  before_send: (event) => {
    if (!event) return event;
    const version = drawnVersion(document.cookie);
    if (version) {
      event.properties[`$feature/${HOME_FLAG}`] = version;
      const clicks: Record<string, unknown[]> | undefined = event.properties.$heatmap_data;
      if (clicks) {
        const filed: typeof clicks = {};
        for (const [href, list] of Object.entries(clicks)) (filed[heatmapUrl(href, version)] ??= []).push(...list);
        event.properties.$heatmap_data = filed;
      }
    } else delete event.properties[`$feature/${HOME_FLAG}`];
    return event;
  },
  // Dev servers and previews stay out of the figures, as in cloud-web.
  opt_out_capturing_by_default: !/^(www\.)?openinary\.dev$/.test(location.hostname),
});

// The experiment's exposure. The site draws the version, so the SDK never
// evaluates the flag and never sends $feature_flag_called: without it PostHog
// counts almost nobody in the experiment.
const exposed = exposure(location.pathname, document.cookie);
if (exposed) posthog.capture("$feature_flag_called", exposed);

// Forward data-track-event="name" (+ data-track-prop-*) clicks as named events
document.addEventListener(
  "click",
  (e) => {
    const el = (e.target as Element | null)?.closest?.("[data-track-event]");
    if (!(el instanceof HTMLElement) || !el.dataset.trackEvent) return;
    const props: Record<string, string> = {};
    for (const [k, v] of Object.entries(el.dataset)) {
      if (k.startsWith("trackProp") && v)
        props[k.slice("trackProp".length).toLowerCase()] = v;
    }
    posthog.capture(el.dataset.trackEvent, props);
  },
  { capture: true }
);

// Every press on something that does something: which one, and in which part of
// the page. Fields are named by their label, what is typed in them is never read.
document.addEventListener(
  "click",
  (e) => {
    const el = (e.target as Element | null)?.closest?.("a, button, summary, input, select, textarea");
    if (!el || !e.isTrusted) return;
    const field = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
    const label = el.getAttribute("aria-label") ?? (field ? el.labels?.[0]?.textContent : el.textContent);
    const part = el.closest("header, footer, section");
    posthog.capture("page_clicked", {
      label: label?.replace(/\s+/g, " ").trim().slice(0, 80) || el.tagName.toLowerCase(),
      to: el instanceof HTMLAnchorElement ? el.origin + el.pathname : undefined,
      section: part?.matches("section") ? (part.querySelector("h1, h2")?.textContent?.trim().slice(0, 80) ?? part.id) : (part?.tagName.toLowerCase() ?? "top"),
    });
  },
  { capture: true }
);
