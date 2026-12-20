import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { recordLastLogin } from "../src/lib/last-login.ts";

const userId = "adc9c29c-966b-4596-aa5b-84d890a33920";
const now = Date.parse("2026-12-20T14:40:00Z");
const key = `mni:last-login-write:v2:${userId}`;
function setup(result: "success" | "error" | "empty" = "success", signedIn = true) {
  const requests: { url: string; body: string }[] = [];
  const values = new Map<string, string>();
  const storage = {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => { values.set(k, v); },
  };
  const client = createClient("https://test.invalid", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const url = String(input);
      if (url.includes("/auth/v1/user")) {
        return new Response(JSON.stringify(signedIn ? { id: userId } : { message: "Unauthorized" }), { status: signedIn ? 200 : 401 });
      }
      requests.push({ url, body: String(init?.body) });
      return new Response(JSON.stringify(result === "success" ? [{ id: userId }] : result === "empty" ? [] : { message: "Rejected" }), { status: result === "error" ? 400 : 200, headers: { "Content-Type": "application/json" } });
    } },
  });
  mock.method(client.auth, "getUser", async () => ({
    data: { user: signedIn ? { id: userId } : null }, error: null,
  }));
  return { client, storage, values, requests };
}

test("last login updates only the authenticated user's profile and throttles only after success", async () => {
  const s = setup();
  await recordLastLogin(s.client, s.storage, now);
  assert.equal(s.requests.length, 1);
  assert.equal(new URL(s.requests[0]!.url).searchParams.get("id"), `eq.${userId}`);
  assert.deepEqual(JSON.parse(s.requests[0]!.body), { last_login_at: new Date(now).toISOString() });
  assert.equal(s.values.get(key), String(now));
  await recordLastLogin(s.client, s.storage, now + 1000);
  assert.equal(s.requests.length, 1);
  await recordLastLogin(s.client, s.storage, now + 6 * 60 * 60 * 1000);
  assert.equal(s.requests.length, 2);
});

for (const result of ["error", "empty"] as const) {
  test(`${result} update leaves last login retryable`, async () => {
    const s = setup(result);
    await recordLastLogin(s.client, s.storage, now);
    await recordLastLogin(s.client, s.storage, now + 1000);
    assert.equal(s.values.has(key), false);
    assert.equal(s.requests.length, 2);
  });
}

test("old failed-write keys and another user's throttle do not suppress the update", async () => {
  const s = setup();
  s.values.set("mni:last-login-write", String(now));
  s.values.set("mni:last-login-write:v2:other-user", String(now));
  await recordLastLogin(s.client, s.storage, now);
  assert.equal(s.requests.length, 1);
});

test("no signed-in user means no profile update", async () => {
  const s = setup("success", false);
  await recordLastLogin(s.client, s.storage, now);
  assert.equal(s.requests.length, 0);
  assert.equal(s.values.size, 0);
});

test("unavailable browser storage does not prevent last login from saving", async () => {
  const s = setup();
  await recordLastLogin(s.client, { getItem: () => { throw Error("Private mode"); }, setItem: () => { throw Error("Private mode"); } }, now);
  assert.equal(s.requests.length, 1);
});
