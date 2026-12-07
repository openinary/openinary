export type OnboardingVariant = "cloud" | "self-hosted";

export type OnboardingStepId = "who" | "profile" | "use_cases" | "source" | "plan" | "invite" | "team_access";

/** The steps a person sees, in order. */
export function onboardingSteps(
  variant: OnboardingVariant,
  { team, joining, plans, canInvite = true }: { team: boolean; joining: boolean; plans: boolean; canInvite?: boolean },
): OnboardingStepId[] {
  if (joining) return ["profile", "use_cases", "source"];
  const steps: OnboardingStepId[] = ["who", "profile", "use_cases", "source"];
  if (variant === "cloud" && plans) steps.push("plan");
  if (team && variant === "self-hosted") steps.push("team_access");
  if (team && variant === "cloud" && canInvite) steps.push("invite");
  return steps;
}
