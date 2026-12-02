import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "./route";

const request = (payload: unknown, extra: Record<string, string> = {}) => new Request("https://trade.example/api/ai/shipment-readiness", {
  method: "POST", headers: { "content-type": "application/json", ...extra }, body: JSON.stringify(payload),
});

test("readiness priority accepts only issue codes and has a local fallback", async () => {
  const response = await POST(request({ issues: ["cash_gap"] }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { state: "local", issue: "cash_gap" });
  assert.equal((await POST(request({ issues: ["cash_gap"], availableCash: 200_000 }))).status, 400);
  assert.equal((await POST(request({ issues: ["private@example.test"] }))).status, 400);
  assert.equal((await POST(request({ issues: ["cash_gap", "cash_gap"] }))).status, 400);
  assert.equal((await POST(request({ issues: ["cash_gap"] }, { origin: "https://elsewhere.example" }))).status, 403);
});
