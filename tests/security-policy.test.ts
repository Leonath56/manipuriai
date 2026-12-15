import test from "node:test";
import assert from "node:assert/strict";
import { safeReturnPath, adminSearchFilter, conversationTurns } from "../src/lib/security-policy.ts";
import { trialToken, trialSessionId, trialCookie, isSameOriginTrialRequest } from "../src/lib/trial-session.server.ts";

test("sign-in returns only to local paths", () => {
  assert.equal(safeReturnPath("/chat?tab=recent"), "/chat?tab=recent");
  for (const path of ["https://evil.example", "//evil.example", "/\\evil.example", "/%5cevil.example", "/%2fevil.example", "/%252fevil.example", "/\nevil.example"]) assert.equal(safeReturnPath(path), null);
});
test("admin search keeps injected filter clauses inside a quoted literal", () => {
  assert.equal(adminSearchFilter('x,plan.eq.max'), 'email.ilike."%x,plan.eq.max%",username.ilike."%x,plan.eq.max%",full_name.ilike."%x,plan.eq.max%"');
  assert.ok(adminSearchFilter('%_*"').includes('\\\\%\\\\_\\\\*\\"'));
});
test("saved system roles never enter conversation history", () => {
  assert.deepEqual(conversationTurns([{ role: "system" }, { role: "user" }, { role: "assistant" }, { role: "tool" }]), [{ role: "user" }, { role: "assistant" }]);
});
test("trial identity comes only from its private cookie", async () => {
  const token = "ab".repeat(32);
  assert.equal(trialToken(new Request("https://example.com/api", { headers: { cookie: `manipuri_trial=${token}` } })), token);
  assert.equal(trialToken(new Request("https://example.com/api", { headers: { cookie: "manipuri_trial=somebody-elses-id" } })), null);
  assert.notEqual(await trialSessionId(token), token);
  assert.equal(await trialSessionId(token), await trialSessionId(token));
});
test("trial credentials are private and cross-site requests are rejected", () => {
  const request = new Request("https://example.com/api");
  assert.match(trialCookie(request), /HttpOnly; SameSite=Strict/);
  assert.match(trialCookie(request), /; Secure$/);
  assert.equal(isSameOriginTrialRequest(new Request(request, { headers: { origin: "https://evil.example" } })), false);
  assert.equal(isSameOriginTrialRequest(new Request(request, { headers: { origin: "https://example.com" } })), true);
});