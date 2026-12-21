import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { PLAN_LIMITS, computeSubscriptionEnd, type Plan } from "./plans";
import { paymentSettlementAction } from "./payment-settlement";

const CreateOrderInput = z.object({
  plan: z.enum(["pro", "max"]),
});

export const createRazorpayOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => CreateOrderInput.parse(i))
  .handler(async ({ data, context }) => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) throw new Error("Payments are not configured.");

    const info = PLAN_LIMITS[data.plan as Plan];
    const amount = info.priceInPaise;
    if (amount < 100) throw new Error("Invalid amount");

    const receipt = `u_${context.userId.slice(0, 8)}_${Date.now().toString(36)}`.slice(0, 40);

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const resp = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${auth}`,
      },
      body: JSON.stringify({
        amount,
        currency: "INR",
        receipt,
        notes: { user_id: context.userId, plan: data.plan },
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      if (resp.status === 401) throw new Error("Razorpay auth failed.");
      throw new Error(`Razorpay error: ${resp.status} ${errText.slice(0, 200)}`);
    }
    const order = (await resp.json()) as { id: string; amount: number; currency: string };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("payments").insert({
      user_id: context.userId,
      razorpay_order_id: order.id,
      plan: data.plan,
      amount_paise: amount,
      currency: "INR",
      status: "created",
    });

    return {
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      key_id: keyId,
      plan: data.plan,
    };
  });

const VerifyInput = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export const verifyRazorpayPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => VerifyInput.parse(i))
  .handler(async ({ data, context }) => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) throw new Error("Payments are not configured.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { createHmac, timingSafeEqual } = await import("crypto");
    const expected = createHmac("sha256", keySecret)
      .update(`${data.razorpay_order_id}|${data.razorpay_payment_id}`)
      .digest("hex");

    const a = Buffer.from(expected);
    const b = Buffer.from(data.razorpay_signature);
    const ok = a.length === b.length && timingSafeEqual(a, b);
    if (!ok) {
      await supabaseAdmin
        .from("payments")
        .update({ status: "signature_failed", razorpay_payment_id: data.razorpay_payment_id, updated_at: new Date().toISOString() })
        .eq("razorpay_order_id", data.razorpay_order_id)
        .eq("user_id", context.userId);
      throw new Error("Invalid payment signature");
    }

    // Load the order row to determine plan (trust server state, not client)
    const { data: paymentRow } = await supabaseAdmin
      .from("payments")
      .select("plan, status")
      .eq("razorpay_order_id", data.razorpay_order_id)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (!paymentRow) throw new Error("Order not found");

    // Idempotency: a duplicate verify call (retried checkout, double webhook)
    // must not extend the subscription window. If this order was already
    // marked paid, return the current plan without touching anything.
    if (paymentRow.status === "paid") {
      const { data: existing } = await supabaseAdmin
        .from("profiles")
        .select("plan")
        .eq("id", context.userId)
        .maybeSingle();
      return { ok: true, plan: (existing?.plan as Plan | undefined) ?? "free" };
    }

    // Independently confirm the captured amount with Razorpay; never trust the DB row alone.
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const payResp = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(data.razorpay_payment_id)}`,
      { headers: { Authorization: `Basic ${auth}` } },
    );
    if (!payResp.ok) throw new Error("Could not verify payment with the payment provider.");
    type ProviderPayment = {
      order_id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    };
    let payment = (await payResp.json()) as ProviderPayment;

    if (payment.order_id !== data.razorpay_order_id || payment.currency !== "INR") {
      throw new Error("Payment could not be verified.");
    }

    // Derive the plan from the amount actually paid, not from the stored row.
    const paidAmount = payment.amount ?? 0;
    const plan = (["max", "pro"] as Plan[]).find(
      (p) => PLAN_LIMITS[p].priceInPaise === paidAmount,
    );
    if (!plan) throw new Error("Paid amount does not match any plan.");

    // An "authorized" payment is only a hold: collect it now, and grant the
    // plan solely once the provider confirms the money was captured.
    if (paymentSettlementAction(payment.status) === "capture") {
      const paymentUrl = `https://api.razorpay.com/v1/payments/${encodeURIComponent(data.razorpay_payment_id)}`;
      const captureResp = await fetch(`${paymentUrl}/capture`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
        body: JSON.stringify({ amount: paidAmount, currency: "INR" }),
      });
      if (captureResp.ok) {
        payment = (await captureResp.json()) as ProviderPayment;
      } else {
        // The provider may have captured it automatically in the meantime.
        const recheck = await fetch(paymentUrl, { headers: { Authorization: `Basic ${auth}` } });
        if (recheck.ok) payment = (await recheck.json()) as ProviderPayment;
      }
    }

    if (
      paymentSettlementAction(payment.status) !== "grant" ||
      payment.order_id !== data.razorpay_order_id ||
      payment.currency !== "INR" ||
      payment.amount !== paidAmount
    ) {
      throw new Error(
        "Your payment hasn't been collected yet, so the plan was not activated. If money was deducted, it will be returned by your bank.",
      );
    }

    await supabaseAdmin
      .from("payments")
      .update({
        status: "paid",
        razorpay_payment_id: data.razorpay_payment_id,
        razorpay_signature: data.razorpay_signature,
        updated_at: new Date().toISOString(),
      })
      .eq("razorpay_order_id", data.razorpay_order_id)
      .eq("user_id", context.userId);

    // Upgrade user's plan (service role bypasses the plan self-upgrade guard)
    // and stamp the subscription window. Same-plan renewal of an active plan
    // extends from the current end date; a plan CHANGE (e.g. Pro → Max)
    // replaces the old subscription and starts a fresh one-month window from
    // this payment — the old plan's remaining days are not carried forward.
    const now = new Date();
    const { data: currentProfile } = await supabaseAdmin
      .from("profiles")
      .select("plan, subscription_end")
      .eq("id", context.userId)
      .maybeSingle();

    const windowEnd = computeSubscriptionEnd({
      now,
      currentPlan: currentProfile?.plan as Plan | undefined,
      currentEnd: currentProfile?.subscription_end,
      newPlan: plan,
    });

    await supabaseAdmin
      .from("profiles")
      .update({
        plan,
        subscription_start: now.toISOString(),
        subscription_end: windowEnd.toISOString(),
        subscription_status: "active",
      })
      .eq("id", context.userId);


    return { ok: true, plan };
  });
