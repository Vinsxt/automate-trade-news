import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import { POST as askRegulation } from "../../app/api/regulations/ask/route";
import { proxy } from "../../proxy";
import { prototypeTrialSession, withPrototypeTrial } from "./prototype-trial";

const origin = "https://trial.example";
const jwt = (role: string) => `header.${Buffer.from(JSON.stringify({ role, exp: 4_000_000_000 })).toString("base64url")}.signature`;
function enable(t: TestContext) {
  const old = process.env;
  process.env = {
    NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", PUBLIC_AI_TRUST_VERCEL: "true",
    PUBLIC_AI_ENABLED: "true", PUBLIC_AI_ORIGIN: origin, PUBLIC_AI_IP_SECRET: "aa".repeat(32),
    PROTOTYPE_RAG_ENABLED: "true", PROTOTYPE_RAG_BUDGET_APPROVED: "true",
    TURNSTILE_SITE_KEY: "fixture_site_enabled", TURNSTILE_SECRET_KEY: "fixture_secret_enabled",
    GUEST_SESSION_SECRET: "bb".repeat(32), REGULATION_ANSWERS_ENABLED: "true", GEMINI_API_KEY: "fixture",
    REGULATION_PRODUCTION_PINECONE_KEY: "fixture", REGULATION_E5_TOKENIZER: ".deploy/e5-tokenizer.json",
    PINECONE_PLAN: "starter", PINECONE_INDEX_NAME: "fixture-index",
    REGULATION_SEARCH_SUPABASE_JWT: jwt("regulation_search"), PROTOTYPE_RAG_SUPABASE_JWT: jwt("prototype_regulation_runtime"),
    NEXT_PUBLIC_SUPABASE_URL: "https://trial-db.example", NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture-publishable",
  };
  t.after(() => { process.env = old; });
}

function request(path: string, options: { body?: object; cookie?: string; ip?: string; origin?: string; id?: string } = {}) {
  return new NextRequest(origin + path, {
    method: options.body ? "POST" : "GET",
    headers: { host: "trial.example", origin: options.origin ?? origin, "x-vercel-forwarded-for": options.ip ?? "192.0.2.8",
      "x-forwarded-for": "198.51.100.2", "x-research-request-id": options.id ?? randomUUID(),
      ...(options.cookie && { cookie: options.cookie }), "content-type": "application/json" },
    body: options.body && JSON.stringify(options.body),
  });
}

test("trial is disabled by default and exposes only the allowed methods when turned on", async (t) => {
  enable(t);
  delete process.env.PROTOTYPE_RAG_ENABLED;
  assert.equal((await proxy(request("/regulations"))).status, 404);
  process.env.PROTOTYPE_RAG_ENABLED = "true";
  assert.equal((await proxy(request("/regulations"))).status, 200);
  assert.equal((await proxy(request("/api/regulations/ask"))).status, 404);
  for (const path of ["/api/regulations/search", "/api/ai/analyze", "/api/admin/ingest", "/account", "/auth/callback"]) {
    assert.equal((await proxy(request(path, { body: {} }))).status, 404);
  }
});

test("verified guests share five daily questions, including failed research attempts", async (t) => {
  enable(t);
  delete process.env.GEMINI_API_KEY;
  delete process.env.REGULATION_ANSWERS_ENABLED;
  let hashedIp: string;
  let verificationUsed = false;
  let settleReplies = 0;
  let remaining = 5;
  let storeOffline = false;
  const calls: string[] = [];
  const reset = "2099-01-02T00:00:00+00:00";
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const name = url.pathname.split("/").at(-1)!;
    calls.push(name);
    if (name === "siteverify") {
      return Response.json({ success: true, hostname: "trial.example", action: "guest_session", challenge_ts: new Date().toISOString() });
    }
    const args = JSON.parse(String(init?.body ?? "{}"));
    if (name === "reserve_guest_verification") {
      if (verificationUsed) return Response.json({ reason: "verification_replayed", reset_at: null });
      verificationUsed = true;
      hashedIp = args.p_ip;
      assert.match(hashedIp, /^[a-f0-9]{64}$/);
      return Response.json({ reason: null, reset_at: null });
    }
    if (name === "regulation_vector_publications") {
      assert.equal(url.searchParams.get("namespace"), "eq.indonesia-export-regulations-prod");
      return Response.json([]);
    }
    if (name === "reserve_prototype_regulation_provider") {
      return Response.json(args.p_amounts.gemini_calls ? { reason: "trial_provider_exhausted", reset_at: null }
        : { reason: null, reset_at: reset });
    }
    assert.equal(name, "prototype_regulation_credit");
    assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${jwt("prototype_regulation_runtime")}`);
    assert.equal(args.p_ip, hashedIp);
    if (storeOffline) return Response.json({ message: "fixture outage" }, { status: 503 });
    if (remaining === 0 && args.p_action === "admit") {
      return Response.json({ reason: "global_day", reset_at: reset, outcome: null, remaining });
    }
    const outcome = args.p_outcome ?? null;
    if (args.p_action === "admit") remaining--;
    if (outcome === "invalid_request") remaining++;
    if (outcome === "missing_evidence" && ++settleReplies === 1) {
      assert.equal(outcome, "missing_evidence");
      return Response.json({ message: "fixture lost acknowledgement" }, { status: 503 });
    }
    return Response.json({
      reason: null, reset_at: reset, outcome,
      remaining,
    });
  });
  const query = { query: "Dokumen apa saja yang diperlukan untuk ekspor?" };
  assert.equal((await askRegulation(request("/api/regulations/ask", { body: query }))).status, 401);
  assert.equal((await prototypeTrialSession(request("/api/guest/session", { body: { token: "fixture" }, origin: "https://elsewhere.example" }))).status, 403);
  const issuance = await prototypeTrialSession(request("/api/guest/session", { body: { token: "fixture" } }));
  assert.equal(issuance.status, 200);
  assert.equal((await issuance.json()).trialRemaining, 5);
  const setCookie = issuance.headers.get("set-cookie")!;
  assert.ok(setCookie.startsWith("__Host-gti-trial=") && setCookie.includes("; HttpOnly") && setCookie.includes("; Secure"));
  const cookie = setCookie.split(";")[0];
  assert.equal((await prototypeTrialSession(request("/api/guest/session", { body: { token: "fixture" } }))).status, 409);
  const signal = new AbortController().signal;
  const ask = () => request("/api/regulations/ask", { body: query, cookie });
  const malformed = await askRegulation(request("/api/regulations/ask", { body: { query: "a".repeat(9000) }, cookie }));
  assert.equal(malformed.status, 413);
  assert.equal(malformed.headers.get("X-Trial-Remaining"), "5");
  const missing = await withPrototypeTrial(ask(), signal,
    async () => ({ response: Response.json({ evidenceStatus: "insufficient" }), outcome: "missing_evidence" }));
  assert.equal(missing.headers.get("X-Trial-Remaining"), "4");
  assert.equal(settleReplies, 2);
  const supported = await withPrototypeTrial(ask(), signal,
    async () => ({ response: Response.json({ evidenceStatus: "supported" }), outcome: "supported" }));
  assert.equal(supported.headers.get("X-Trial-Remaining"), "3");
  const excerpts = await withPrototypeTrial(ask(), signal, async (budget) => {
    await assert.rejects(budget.reserve({ gemini_calls: 1 }, true), /trial_provider_exhausted/);
    await budget.reserve({ pinecone_queries: 1, pinecone_reads: 25 });
    return { response: Response.json({ evidenceStatus: "partial" }), outcome: "incomplete" };
  });
  assert.equal(excerpts.status, 200);
  assert.equal(excerpts.headers.get("X-Trial-Remaining"), "2");
  const limit = await withPrototypeTrial(ask(), signal, async (budget) => {
    await budget.reserve({ gemini_calls: 1 });
    return assert.fail("provider call would exceed the lifetime cap");
  });
  assert.equal(limit.status, 429);
  assert.equal(limit.headers.get("X-Trial-Remaining"), "1");
  const inactive = await askRegulation(ask());
  assert.equal(inactive.status, 503);
  assert.ok(calls.includes("regulation_vector_publications"));
  assert.equal(inactive.headers.get("X-Trial-Remaining"), "0");
  const full = await withPrototypeTrial(ask(), signal, async () => assert.fail("blocked guest reached research"));
  assert.equal(full.status, 429);
  assert.equal(full.headers.get("X-Trial-Remaining"), "0");
  assert.ok(Number(full.headers.get("Retry-After")) > 0);
  assert.deepEqual(await full.json(), { error: { code: "global_day", resetAt: reset } });
  storeOffline = true;
  assert.equal((await withPrototypeTrial(ask(), signal, async () => assert.fail("no provider during store outage"))).status, 503);
  assert.equal((await prototypeTrialSession(request("/api/guest/session", { cookie, ip: "invalid" }))).status, 503);
  process.env.PUBLIC_AI_ENABLED = "false";
  assert.equal((await withPrototypeTrial(ask(), signal, async () => assert.fail("kill switch must block"))).status, 503);
});
