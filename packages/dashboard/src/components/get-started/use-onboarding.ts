"use client";

import { useOpeninary, useStorageLevel } from "@openinary/ui";
import { useSyncExternalStore } from "react";

import { useDashboard } from "../../adapter";

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  href: string;
  /** What the button says while this is the step to do next. */
  action: string;
  /** For steps only the user's app can complete: what is being waited on. */
  waiting?: string;
  /** For agent steps: what to ask the agent, with a copy button. */
  prompt?: string;
  done: boolean;
}

export type SetupPath = "agent" | "code";

const PATH_KEY = "openinary:setup-path";
const listeners = new Set<() => void>();
const readPath = () => localStorage.getItem(PATH_KEY) as SetupPath | null;

/** The chosen path, kept per browser and shared by every caller. */
function useStoredPath() {
  const stored = useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    readPath,
    () => null,
  );
  const setPath = (path: SetupPath) => {
    localStorage.setItem(PATH_KEY, path);
    for (const notify of listeners) notify();
  };
  return [stored, setPath] as const;
}

/**
 * The setup guide, in two paths that end the same way. "With an agent"
 * (Cloud only, it hosts the MCP server) has the agent do the work; "In your
 * code" wires the app up by hand. Then, either way, the account steps.
 *
 * Upload and delivery tick only from outside the dashboard: an agent's upload
 * goes through a signed URL like the app's, and the dashboard's own traffic
 * is never counted (see each app's useOnboardingSignals). Setup is complete
 * once either path is done, whichever one is showing.
 *
 * A read-only account (a self-hosted viewer) can only try a transformation.
 */
export function useOnboarding(): {
  /** The steps of the path showing, then the shared ones. */
  steps: OnboardingStep[];
  /** How many of `steps` come from the path; the rest are shared. */
  pathLength: number;
  path: SetupPath;
  /** Null when there is only one path (self-hosted, read-only). */
  setPath: ((path: SetupPath) => void) | null;
  completed: number;
  total: number;
  isComplete: boolean;
  /** One path is done, whatever the account steps (invite, pay as you go) say. */
  isSetUp: boolean;
  /** False until every source has answered - don't render a 0/3 flash. */
  isReady: boolean;
} {
  const { useHasApiKey, useOnboardingSignals, useConnectedAgents, useAccountSignals } =
    useDashboard();
  const hasKey = useHasApiKey();
  const { hasUploaded, hasDelivered } = useOnboardingSignals();
  const agents = useConnectedAgents?.().agents;
  const account = useAccountSignals?.();
  const { data: root } = useStorageLevel("");
  const { readOnly } = useOpeninary();
  const [stored, storePath] = useStoredPath();

  const hasAgentPath = !!useConnectedAgents && !readOnly;
  const hasAgent = agents === undefined ? undefined : agents.length > 0;
  const hasFolder = root === undefined ? undefined : root.folders.length > 0;

  const transform: OnboardingStep = {
    id: "transform",
    title: "Transform an asset",
    description: "Resize, crop or convert from the URL. The original stays untouched.",
    href: "/get-started/images",
    action: "Try a transformation",
    waiting: "Waiting for your first delivery",
    done: hasDelivered ?? false,
  };

  const agentPath: OnboardingStep[] = [
    {
      id: "agent",
      title: "Connect your AI agent",
      description:
        "Add the MCP server to Claude, Cursor or any MCP client. It signs in with your account.",
      href: "/get-started",
      action: "Connect your agent",
      done: hasAgent ?? false,
    },
    {
      id: "agent-upload",
      title: "Ask it to upload a file",
      description: "Your agent puts it in your bucket and hands back the URL.",
      href: "/get-started",
      action: "Copy the prompt",
      prompt: "Upload ./hero.jpg to Openinary in a folder called launch",
      done: hasUploaded ?? false,
    },
    {
      id: "agent-transform",
      title: "Ask it for a variant",
      description: "It builds the transformation URL for you.",
      href: "/get-started/images",
      action: "Copy the prompt",
      prompt: "Give me hero.jpg at 800px wide, as AVIF",
      done: hasDelivered ?? false,
    },
  ];

  const codePath: OnboardingStep[] = readOnly
    ? [transform]
    : [
        {
          id: "key",
          title: "Create an API key",
          description: "Shown once, so keep it in your environment variables.",
          href: "/settings/api-keys",
          action: "Create a key",
          done: hasKey ?? false,
        },
        {
          id: "upload",
          title: "Send an upload from your app",
          description:
            "Install the uploader: one component and a signing route, so your key never reaches the browser.",
          href: "/get-started/integrate",
          action: "See how to upload",
          waiting: "Waiting for your first upload",
          done: hasUploaded ?? false,
        },
        {
          id: "folder",
          title: "Create a folder",
          description: "Group files by project. Folders show up in every file path.",
          href: "/",
          action: "Open your files",
          done: hasFolder ?? false,
        },
        transform,
      ];

  const shared: OnboardingStep[] = [];
  if (account && account.hasTeammate !== null) {
    shared.push({
      id: "invite",
      title: "Invite a teammate",
      description: "Share the account, with a role each.",
      href: "/settings/team",
      action: "Invite",
      done: account.hasTeammate ?? false,
    });
  }
  if (account && account.onPayAsYouGo !== null) {
    shared.push({
      id: "payg",
      title: "Switch to pay as you go",
      description: "A monthly minimum, then you pay for what you use.",
      href: "/settings/billing",
      action: "See pricing",
      done: account.onPayAsYouGo ?? false,
    });
  }

  // Someone who already wired their app by hand lands on that path.
  const path: SetupPath = !hasAgentPath
    ? "code"
    : (stored ?? (hasKey && !hasAgent ? "code" : "agent"));
  const pathSteps = path === "agent" ? agentPath : codePath;
  const steps = [...pathSteps, ...shared];
  const completed = steps.filter((step) => step.done).length;
  const allDone = (list: OnboardingStep[]) => list.every((step) => step.done);

  const isSetUp = allDone(codePath) || (hasAgentPath && allDone(agentPath));

  return {
    steps,
    pathLength: pathSteps.length,
    path,
    setPath: hasAgentPath ? storePath : null,
    completed,
    total: steps.length,
    isComplete: allDone(shared) && isSetUp,
    isSetUp,
    isReady:
      hasKey !== undefined &&
      hasUploaded !== undefined &&
      hasDelivered !== undefined &&
      (readOnly || hasFolder !== undefined) &&
      (!hasAgentPath || hasAgent !== undefined) &&
      (!account ||
        (account.hasTeammate !== undefined && account.onPayAsYouGo !== undefined)),
  };
}
