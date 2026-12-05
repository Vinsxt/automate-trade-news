import assert from "node:assert/strict";
import test from "node:test";
import { researchInput } from "../regulations/hybrid/query";
import { allowsAiOrigin, readApiJson } from "./request";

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
