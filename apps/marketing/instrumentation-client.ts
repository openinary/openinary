import { POSTHOG } from "@openinary/site";
import posthog from "posthog-js";

import { drawnVersion, HOME_FLAG, previewCookie } from "@/lib/homepage-test";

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
    if (version) event.properties[`$feature/${HOME_FLAG}`] = version;
    else delete event.properties[`$feature/${HOME_FLAG}`];
    return event;
  },
  // Dev servers and previews stay out of the figures, as in cloud-web.
  opt_out_capturing_by_default: !/^(www\.)?openinary\.dev$/.test(location.hostname),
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
