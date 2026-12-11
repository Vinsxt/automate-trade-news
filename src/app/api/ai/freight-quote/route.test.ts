import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "./route";

const endpoint = "https://trade.example/api/ai/freight-quote";
const body = { signals: [{ line: 2, category: "storage", aspect: "excluded" }] };
const request = (payload: unknown, extra: Record<string, string> = {}) => new Request(endpoint, {
  method: "POST", headers: { "content-type": "application/json", ...extra }, body: JSON.stringify(payload),
});

test("quote route accepts anonymous categories and rejects quote text or cross-site requests", async () => {
  const result = await POST(request(body));
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { state: "local", line: 2 });
  assert.equal((await POST(request({ ...body, text: "Text never belongs in the request" }))).status, 400);
  assert.equal((await POST(request({ signals: [{ ...body.signals[0], category: "seller@example.test" }] }))).status, 400);
  assert.equal((await POST(request(body, { origin: "https://another.example" }))).status, 403);
  assert.equal((await POST(request(body, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await POST(request({ signals: "x".repeat(8_500) }))).status, 413);
});
