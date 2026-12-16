import test from "node:test";
import assert from "node:assert/strict";
import { imageGenerationPlanError } from "../src/lib/image-access.ts";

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
