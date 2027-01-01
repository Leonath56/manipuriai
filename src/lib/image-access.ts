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

/**
 * The billing period an image credit is charged to: the subscription's start
 * date, or the first of the current month (UTC) when there is none. Work it out
 * once per request, so a refund names the same period as its charge.
 */
export function imageCreditPeriod(subscriptionStart?: string | null, now = new Date()): string {
  return subscriptionStart
    ? String(subscriptionStart).slice(0, 10)
    : `${now.toISOString().slice(0, 7)}-01`;
}
