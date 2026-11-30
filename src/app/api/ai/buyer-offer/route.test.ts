import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "./route";

const request = (payload: unknown, extra: Record<string, string> = {}) => new Request("https://trade.example/api/ai/buyer-offer", {
  method: "POST", headers: { "content-type": "application/json", ...extra }, body: JSON.stringify(payload),
});

test("buyer offer API accepts only anonymous allowed issue codes", async () => {
  const response = await POST(request({ issues: ["cash_gap"] }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { state: "local", issue: "cash_gap" });
  assert.equal((await POST(request({ issues: ["cash_gap"], offer: "Buy 300 kg" }))).status, 400);
  assert.equal((await POST(request({ issues: ["private@example.test"] }))).status, 400);
  assert.equal((await POST(request({ issues: ["cash_gap", "cash_gap"] }))).status, 400);
  assert.equal((await POST(request({ issues: ["cash_gap"] }, { origin: "https://elsewhere.example" }))).status, 403);
});
