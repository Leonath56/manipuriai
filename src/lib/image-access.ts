import type { Plan } from "./plans";

export function imageGenerationPlanError(
  plan: Plan,
  subscriptionStatus?: string | null,
): string | null {
  if (plan === "pro" || plan === "max") return null;
  return subscriptionStatus === "expired"
    ? "Your subscription has expired. Renew your plan to keep generating images."
    : "Image generation is a Pro feature. Upgrade your plan to unlock it.";
}
