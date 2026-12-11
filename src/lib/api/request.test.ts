import assert from "node:assert/strict";
import test from "node:test";
import { researchInput } from "../regulations/hybrid/query";
import { allowsAiOrigin, hasEmptyApiBody, readApiJson } from "./request";

test("production AI checks the configured HTTPS origin and actual Host", (t) => {
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = { ...original, NODE_ENV: "production", PUBLIC_AI_ORIGIN: "https://trade.example" };
  const check = (headers: HeadersInit) => allowsAiOrigin(new Request("https://trade.example/api/ai/buyer-offer", { headers }));
  assert.ok(check({ origin: "https://trade.example", host: "trade.example", "sec-fetch-site": "same-origin" }));
  for (const headers of [
    { host: "trade.example" },
    { host: "trade.example", origin: "https://another.trade.example" },
    { host: "preview.example", origin: "https://trade.example", "x-forwarded-host": "trade.example" },
    { host: "trade.example", origin: "https://trade.example", "sec-fetch-site": "cross-site" },
  ]) assert.equal(check(new Headers(Object.entries(headers))), false);
});

test("JSON input rejects oversized bodies, malformed UTF-8 and incorrect media types", async () => {
  const read = (body: BodyInit, type = "application/json", length?: number) => readApiJson(new Request("https://trade.example", {
    method: "POST", body, headers: { "content-type": type, ...(length && { "content-length": String(length) }) },
  }));
  assert.equal((await read('{}', "application/json", 8193)).status, 413);
  assert.equal((await read(JSON.stringify({ query: "x".repeat(8192) }))).status, 413);
  assert.equal((await read(new Uint8Array([34, 0xff, 34]))).status, 400);
  assert.equal((await read('{}', "text/plain")).status, 415);
  assert.deepEqual(await read('{"query":"Dokumen ekspor?"}'), { status: null, body: { query: "Dokumen ekspor?" } });
});

test("HTTP research only accepts the supported question, dates and filters", () => {
  const question = { query: "Dokumen ekspor?", hsCode: "0901.11.00", asOf: "2024-02-29", productHs: "090111" };
  const result = researchInput.parse(question);
  assert.equal(result.hsCode, "09011100");
  assert.equal(result.topK, 30);
  for (const invalid of [
    { hsCode: "0901.XX" }, { asOf: "2024-02-30" }, { asOf: "9999-01-01" },
    { productHs: "123456" }, { namespace: "another-dataset" }, { topK: 20 },
    { documentId: "internal" }, { limit: 3 }, { page: 1 }, { history: [] },
    { model: "custom" }, { tokenLimit: 100 }, { url: "https://another.example" },
  ]) assert.equal(researchInput.safeParse({ ...question, ...invalid }).success, false);
});

test("a bodyless API accepts an empty Next.js POST stream and rejects bytes", async () => {
  const post = (body: string) => new Request("https://trade.example/api/ai/coffee-outlook/release", { method: "POST", body });
  assert.equal(await hasEmptyApiBody(post("")), true);
  assert.equal(await hasEmptyApiBody(post("{}")), false);
});

test("coffee HTTP routes admit a bodyless POST and reject a nonempty body", async (t) => {
  const previous = process.env;
  process.env = { NODE_ENV: "development", PUBLIC_AI_ENABLED: "false" };
  t.after(() => { process.env = previous; });
  const [outlook, comparison] = await Promise.all([
    import("../../app/api/ai/coffee-outlook/[snapshot]/route"),
    import("../../app/api/ai/coffee-comparison/[snapshot]/route"),
  ]);
  const snapshot = "a".repeat(64);
  const paths = [
    [outlook.POST, "coffee-outlook", ""],
    [comparison.POST, "coffee-comparison", "?first=US&second=DE&year=2025&shipment=&buyer="],
  ] as const;
  for (const [post, path, query] of paths) {
    const send = (body: string) => post(new Request(`http://localhost/api/ai/${path}/${snapshot}${query}`, {
      method: "POST", body,
    }), { params: Promise.resolve({ snapshot }) });
    assert.equal((await send("")).status, 503);
    assert.equal((await send("{}")).status, 400);
  }
});
