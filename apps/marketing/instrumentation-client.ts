import { POSTHOG } from "@openinary/site";
import posthog from "posthog-js";

posthog.init(POSTHOG.key, {
  api_host: POSTHOG.apiHost,
  ui_host: POSTHOG.uiHost,
  defaults: POSTHOG.defaults,
});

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
