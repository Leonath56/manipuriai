/**
 * What to do with a provider payment before a paid plan may be granted.
 *
 * Only money that has actually been collected ("captured") unlocks a plan. An
 * "authorized" payment is merely a hold on the card: it must be captured first,
 * and anything else (created, failed, refunded) never grants access.
 */
export type SettlementAction = "grant" | "capture" | "reject";

export function paymentSettlementAction(status: string | null | undefined): SettlementAction {
  if (status === "captured") return "grant";
  if (status === "authorized") return "capture";
  return "reject";
}
