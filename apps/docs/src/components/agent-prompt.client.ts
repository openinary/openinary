import { mount } from "@cloudflare/nimbus-docs/client";
import posthog from "posthog-js";

const RESET_MS = 1500;

function initAgentPrompt(root: HTMLElement): () => void {
  const button = root.querySelector<HTMLButtonElement>("[data-nb-agent-prompt-copy]");
  const status = root.querySelector<HTMLElement>("[data-nb-agent-prompt-status]");
  const prompt = button?.dataset.copy;
  if (!button || !prompt) return () => {};

  let timer: number | undefined;
  const onCopy = async () => {
    let copied = true;
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      copied = false;
    }
    // Same event as the site's hero and the dashboard's Home. PostHog is
    // only initialised in production (Analytics.astro); before that,
    // capture is a no-op.
    if (copied) {
      posthog.capture("agent_prompt_copied", {
        surface: root.dataset.surface ?? "docs",
        prompt: "generic",
      });
    }
    if (!root.isConnected) return;
    if (copied) button.dataset.state = "copied";
    if (status) status.textContent = copied ? "Prompt copied" : "Couldn't copy the prompt";
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      delete button.dataset.state;
      if (status) status.textContent = "";
    }, RESET_MS);
  };
  button.addEventListener("click", onCopy);

  return () => {
    button.removeEventListener("click", onCopy);
    if (timer !== undefined) window.clearTimeout(timer);
  };
}

mount("[data-nb-agent-prompt]", initAgentPrompt);
