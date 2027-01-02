import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { computeSubscriptionEnd, type Plan } from "./plans";

/**
 * Grant the plan a verified, captured payment bought — once per order.
 *
 * The database marks the order paid and writes the plan in one locked step, so
 * repeated or simultaneous verifications of one payment add a single month. If
 * the profile changed after we read it (another order activating at the same
 * moment), the window is worked out again from the new dates.
 */
export async function activatePaidPlan(
  admin: SupabaseClient<Database>,
  order: { userId: string; orderId: string; paymentId: string; signature: string; plan: Plan },
): Promise<Plan> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: profile, error: readError } = await admin
      .from("profiles")
      .select("plan, subscription_end")
      .eq("id", order.userId)
      .single();
    if (readError) break;

    const now = new Date();
    const end = computeSubscriptionEnd({
      now,
      currentPlan: profile.plan,
      currentEnd: profile.subscription_end,
      newPlan: order.plan,
    });
    const { data: outcome, error } = await admin.rpc("activate_paid_plan", {
      _user_id: order.userId,
      _order_id: order.orderId,
      _payment_id: order.paymentId,
      _signature: order.signature,
      _plan: order.plan,
      _start: now.toISOString(),
      _end: end.toISOString(),
      _expected_plan: profile.plan,
      ...(profile.subscription_end ? { _expected_end: profile.subscription_end } : {}),
    });
    if (error) {
      console.error("[payments] plan activation failed", error.message);
      break;
    }
    if (outcome === "activated") return order.plan;
    if (outcome === "already_paid") return profile.plan;
  }
  throw new Error("Your payment was received, but the plan could not be activated yet. Please try again.");
}
