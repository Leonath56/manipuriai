import { describe, expect, it } from "vitest";
import { paymentSettlementAction } from "../src/lib/payment-settlement";

describe("paid plans require a collected payment", () => {
  it("grants the plan only when the payment is captured", () => {
    expect(paymentSettlementAction("captured")).toBe("grant");
  });

  it("never grants on an authorized-only payment; it must be captured first", () => {
    expect(paymentSettlementAction("authorized")).toBe("capture");
  });

  it("rejects every other payment state", () => {
    for (const status of ["created", "failed", "refunded", "", undefined, null]) {
      expect(paymentSettlementAction(status)).toBe("reject");
    }
  });
});
