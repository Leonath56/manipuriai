import test from "node:test";
import assert from "node:assert/strict";
import { imageCreditPeriod, imageGenerationPlanError } from "../src/lib/image-access.ts";

test("Free accounts cannot use paid image generation", () => {
  assert.match(imageGenerationPlanError("free", "free") ?? "", /Pro feature/);
});

test("Expired paid accounts cannot use paid image generation", () => {
  assert.match(imageGenerationPlanError("free", "expired") ?? "", /subscription has expired/);
});

test("Active Pro and Max accounts pass the image plan gate", () => {
  assert.equal(imageGenerationPlanError("pro", "active"), null);
  assert.equal(imageGenerationPlanError("max", "active"), null);
});

test("Image credits are charged to the subscription period, or the calendar month without one", () => {
  assert.equal(imageCreditPeriod("2026-12-15T09:30:00+00:00"), "2026-12-15");
  assert.equal(imageCreditPeriod(null, new Date("2027-01-20T00:00:00Z")), "2027-01-01");
});
