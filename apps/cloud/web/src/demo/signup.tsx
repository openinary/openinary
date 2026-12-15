import { Btn, I, Modal } from "@openinary/dashboard";
import { FEATURES, formatAmount, PLANS, UPGRADE_PLAN } from "@openinary/plans";
import { APP_URL } from "@openinary/site";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";

/** What the demo was asked for and can't do, null while the popup is closed. */
let asked: string | null = null;
const listeners = new Set<() => void>();
const set = (call: string | null) => {
  asked = call;
  for (const l of listeners) l();
};
/** The page around the demo measures, the demo itself sends nothing. */
const tell = (what: "shown" | "clicked", call: string) => parent.postMessage({ type: `openinary-demo:signup-${what}`, call }, location.origin);

/** Opens the popup: someone pressed a button that needs a real server. */
export function askSignup(call: string) {
  if (asked === null) tell("shown", call);
  set(call);
}

// The popup says it: the screen that asked keeps its own error toast to itself.
const error = toast.error;
toast.error = (...args) => (asked === null ? error(...args) : "");

/** Not on the free plan: the popup must not promise them. */
const PAID = /^(team\.invite|bucket\.(re)?connect)$/;
const free = (id: (typeof FEATURES)[number]["id"]) => {
  const f = FEATURES.find((x) => x.id === id)!;
  return formatAmount(f, f.free);
};
const perks: [icon: string, text: string][] = [
  ["db", `${free("storage_mb")} of storage for your own files`],
  ["image", `${free("image_transformations")} image transformations a month`],
  ["video", `${free("video_processing_seconds")} of video processing a month`],
  ["key", "API keys for your code and your agents"],
];

/** A link was copied or opened. */
const LINK = /^(copy|open)-url$/;
const why = (call: string | null) => {
  if (LINK.test(call ?? "")) return "This link is for a sample file, so it only loads in the demo. Sign up to get links that work for your own files, no card required.";
  if (PAID.test(call ?? "")) return `This is switched off in the demo. It comes with ${PLANS[UPGRADE_PLAN.id].name}, which you can add any time after a free sign-up.`;
  return "This is switched off in the demo. Sign up to do it on your own files, no card required.";
};

export function SignupPopup() {
  const call = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => asked);
  const signUp = () => {
    tell("clicked", call!);
    window.open(APP_URL, "_blank", "noopener");
    set(null);
  };
  return (
    <Modal
      open={call !== null}
      onOpenChange={(open) => !open && set(null)}
      width={420}
      title={LINK.test(call ?? "") ? "Get links that work everywhere" : "Create your own workspace"}
      desc={why(call)}
      icon={
        <span className="ficon ws-upmark">
          <Logo markOnly className="size-[18px]" />
        </span>
      }
      foot={
        <>
          <Btn onClick={() => set(null)}>Keep exploring</Btn>
          <Btn v="pri" onClick={signUp}>
            Start for free
          </Btn>
        </>
      }
    >
      <div className="perks">
        {perks.map(([icon, text]) => (
          <div key={text}>
            <I n={icon} s="s" />
            <span>
              <b>{text}</b>
            </span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
