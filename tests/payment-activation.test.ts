import { describe, expect, it } from "vitest";
import { activatePaidPlan } from "../src/lib/payment-activation.server";

type Client = Parameters<typeof activatePaidPlan>[0];

/** Stands in for the locked database step: once per order, only on fresh dates. */
function fakeDatabase() {
  const profile = { plan: "pro", subscription_end: "2099-01-10T00:00:00.000Z" };
  const paid = new Set<string>();
  const client = {
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: { ...profile }, error: null }) }) }),
    }),
    rpc: async (_name: string, a: Record<string, string>) => {
      if (paid.has(a["_order_id"]!)) return { data: "already_paid", error: null };
      if (a["_expected_plan"] !== profile.plan || a["_expected_end"] !== profile.subscription_end) {
        return { data: "changed", error: null };
      }
      paid.add(a["_order_id"]!);
      profile.plan = a["_plan"]!;
      profile.subscription_end = a["_end"]!;
      return { data: "activated", error: null };
    },
  } as unknown as Client;
  return { client, profile };
}

const order = (orderId: string) => ({ userId: "u", orderId, paymentId: "p", signature: "s", plan: "pro" as const });

describe("one payment buys one month", () => {
  it("adds a single month when the same payment is verified several times at once", async () => {
    const { client, profile } = fakeDatabase();
    await Promise.all([1, 2, 3].map(() => activatePaidPlan(client, order("a"))));
    expect(profile.subscription_end).toBe("2099-02-10T00:00:00.000Z");
  });

  it("gives both months when two separate payments are verified at once", async () => {
    const { client, profile } = fakeDatabase();
    await Promise.all([activatePaidPlan(client, order("a")), activatePaidPlan(client, order("b"))]);
    expect(profile.subscription_end).toBe("2099-03-10T00:00:00.000Z");
  });
});
