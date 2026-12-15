import test from "node:test";
import assert from "node:assert/strict";
import { getActiveMcpServers, callAuthorizedMcpTool } from "../src/lib/mcp-client.server.ts";

type Client = Parameters<typeof getActiveMcpServers>[0];
function clientFor(isAdmin: boolean, active: boolean): Client {
  return {
    from(table: string) {
      const query = {
        select() { return query; },
        eq() { return query; },
        maybeSingle: async () => ({ data: isAdmin ? { role: "admin" } : null, error: null }),
        then(resolve: (value: unknown) => unknown) {
          return Promise.resolve({ data: table === "mcp_servers" && active ? [{ id: "server", url: "https://integration.example", api_key: null, is_active: true }] : [], error: null }).then(resolve);
        },
      };
      return query;
    },
  } as unknown as Client;
}

test("ordinary signed-in users discover no shared integrations", async () => {
  assert.deepEqual(await getActiveMcpServers(clientFor(false, true), "user"), []);
});
test("ordinary users cannot execute shared integrations", async () => {
  await assert.rejects(callAuthorizedMcpTool(clientFor(false, true), "user", "server", "tool", {}), /unavailable or disabled/);
});
test("disabled integrations are rejected even after successful discovery", async () => {
  assert.equal((await getActiveMcpServers(clientFor(true, true), "admin")).length, 1);
  await assert.rejects(callAuthorizedMcpTool(clientFor(true, false), "admin", "server", "tool", {}), /unavailable or disabled/);
});
test("authorized active integrations can execute", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url) => {
    assert.equal(url, "https://integration.example/tools/call");
    calls++;
    return Response.json({ result: "ok" });
  };
  try {
    assert.deepEqual(await callAuthorizedMcpTool(clientFor(true, true), "admin", "server", "tool", {}), { result: "ok" });
    assert.equal(calls, 1);
  } finally { globalThis.fetch = original; }
});