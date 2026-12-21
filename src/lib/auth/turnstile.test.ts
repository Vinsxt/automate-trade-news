import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import { GET, POST } from "../../app/api/guest/session/route";
import { POST as ask } from "../../app/api/regulations/ask/route";
import { newGuestSession, guestSessionCookie, guestSessionConfiguration, verifyGuestSession } from "./guest-session";
import { verifyTurnstile } from "./turnstile";

import { accountCookie, accountSubject, accountUser, freeAccountQuota } from "../../../tests/fixtures/account";

const resetAt = "2099-01-02T00:00:00+00:00";
const quota = freeAccountQuota(resetAt);
const jwt = (role: string) =>
  `header.${Buffer.from(JSON.stringify({ role, exp: 4_000_000_000 })).toString("base64url")}.signature`;
const host = "trade.example";
const config = { hostname: host, secret: "secret_fixture_live" };
const upstream = (overrides: object = {}) => Response.json({
  success: true, hostname: host, action: "guest_session", challenge_ts: new Date().toISOString(), ...overrides,
});

function production(t: TestContext) {
  const original = process.env;
  process.env = {
    NODE_ENV: "production", PUBLIC_AI_ENABLED: "true",
    VERCEL: "1", VERCEL_ENV: "production", PUBLIC_AI_TRUST_VERCEL: "true", PUBLIC_AI_ORIGIN: `https://${host}`, ACCOUNT_AUTH_ORIGIN: `https://${host}`,
    PUBLIC_AI_IP_SECRET: "bb".repeat(32), GUEST_SESSION_SECRET: "cc".repeat(32),
    TURNSTILE_SITE_KEY: "site_fixture_live", TURNSTILE_SECRET_KEY: config.secret,
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture-reader",
    PUBLIC_AI_SUPABASE_JWT: jwt("public_ai_runtime"), REGULATION_SEARCH_SUPABASE_JWT: jwt("regulation_search"),
    PINECONE_INDEX_NAME: "fixture-index", PINECONE_NAMESPACE: "indonesia-export-regulations-dev", PINECONE_API_KEY: "unused-fixture-key",
  };
  t.after(() => { process.env = original; });
}

function request({ token, cookie, origin = `https://${host}`, query }: { token?: string; cookie?: string; origin?: string; query?: string } = {}) {
  const post = token !== undefined || query !== undefined;
  return new NextRequest(`https://${host}/api/guest/session`, {
    method: post ? "POST" : "GET",
    headers: { host, "x-vercel-forwarded-for": "192.0.2.8",
      cookie: [accountCookie(true), cookie].filter(Boolean).join("; "), ...(post && { origin, "content-type": "application/json" }) },
    ...(post && { body: JSON.stringify(query ? { query } : { token }) }),
  });
}

test("production requires verification and reuses the verified identity for questions", async (t) => {
  production(t);
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL, init?: RequestInit) => {
    const parsed = new URL(url);
    const name = parsed.pathname.split("/").at(-1)!;
    if (name === "user") return Response.json(accountUser);
    calls.push(name);
    if (name === "siteverify") {
      assert.deepEqual(JSON.parse(String(init?.body)), { secret: config.secret, response: "valid-fixture" });
      return upstream();
    }
    if (name === "reserve_guest_verification") {
      const args = JSON.parse(String(init?.body));
      assert.match(args.p_ip, /^[0-9a-f]{64}$/);
      assert.match(args.p_token, /^[0-9a-f]{64}$/);
      return Response.json({ reason: null, reset_at: null, quota: freeAccountQuota(resetAt, 1) });
    }
    if (name === "read_account_ai_quota") return Response.json(quota);
    if (name === "admit_account_ai") {
      assert.equal(JSON.parse(String(init?.body)).p_pool, "production");
      return Response.json({ reason: null, reset_at: null, quota: freeAccountQuota(resetAt, 1) });
    }
    if (name === "release_public_ai") return Response.json(null);
    if (name === "search_regulation_chunks") {
      assert.equal(JSON.parse(String(init?.body)).namespace_name, "indonesia-export-regulations-prod");
      assert.equal(new Headers(init?.headers).get("Authorization"), `Bearer ${jwt("regulation_search")}`);
    }
    return Response.json([]);
  });
  const anonymous = new NextRequest(request().url, { headers: { host, "x-vercel-forwarded-for": "192.0.2.8" } });
  assert.deepEqual(await (await GET(anonymous)).json(), { state: "sign_in_required" });
  assert.deepEqual(await (await GET(request())).json(), { state: "verification_required", siteKey: "site_fixture_live" });
  assert.equal((await ask(request({ query: "What is needed for an export?" }))).status, 401);

  const issued = await POST(request({ token: "valid-fixture" }));
  assert.equal(issued.status, 200);
  const setCookie = issued.headers.get("Set-Cookie")!;
  assert.match(setCookie, /^__Host-trade-guest=.*Path=\//i);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /SameSite=lax/i);
  assert.match(setCookie, /Expires=/i);
  assert.doesNotMatch(setCookie, /Domain=/i);
  const pair = setCookie.split(";")[0];
  const id = verifyGuestSession(pair.split("=")[1], guestSessionConfiguration()!)?.guest.guestId;
  assert.equal(id, accountSubject);
  const other = guestSessionCookie(newGuestSession(), guestSessionConfiguration()!);
  assert.deepEqual(await (await GET(request({ cookie: `${other.name}=${other.value}` }))).json(),
    { state: "verification_required", siteKey: "site_fixture_live" });
  anonymous.cookies.set("__Host-trade-guest", pair.split("=")[1]);
  assert.deepEqual(await (await GET(anonymous)).json(), { state: "sign_in_required" });
  assert.equal((await GET(request({ cookie: pair }))).headers.get("Set-Cookie"), null);
  assert.equal((await POST(request({ token: "not-needed", cookie: pair }))).headers.get("Set-Cookie"), null);
  const before = calls.length;
  assert.equal((await ask(request({ cookie: pair, query: "What is needed for an export?" }))).status, 503);
  assert.equal(calls.length, before);
  assert.equal(calls.filter((name) => name === "siteverify").length, 1);
  assert.equal(calls.filter((name) => name === "reserve_guest_verification").length, 1);
});

test("expired and invalid cookies, previews, missing configuration and official dummy credentials fail closed", async (t) => {
  production(t);
  t.mock.method(globalThis, "fetch", async (url: string | URL) => String(url).endsWith("/user") ? Response.json(accountUser) : assert.fail("must not call an upstream"));
  const expired = guestSessionCookie(newGuestSession(1000), guestSessionConfiguration()!);
  for (const value of ["invalid", expired.value]) {
    assert.equal((await ask(request({ cookie: `${expired.name}=${value}`, query: "What paperwork is required?" }))).status, 401);
  }
  assert.equal((await POST(request({ token: "fixture", origin: "https://wrong.example" }))).status, 403);
  process.env.VERCEL_ENV = "preview";
  assert.equal((await POST(request({ token: "fixture" }))).status, 503);
  process.env.VERCEL_ENV = "production";
  for (const variable of ["GUEST_SESSION_SECRET", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "PUBLIC_AI_ORIGIN"]) {
    const previous = process.env[variable]!;
    delete process.env[variable];
    assert.equal((await POST(request({ token: "fixture" }))).status, 503);
    process.env[variable] = previous;
  }
  for (const prefix of ["1", "2", "3"]) {
    process.env.TURNSTILE_SECRET_KEY = `${prefix}x${"0".repeat(31)}AA`;
    assert.equal((await POST(request({ token: "fixture" }))).status, 503);
  }
  process.env.TURNSTILE_SECRET_KEY = config.secret;
  process.env.TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
  assert.equal((await POST(request({ token: "fixture" }))).status, 503);
});

test("rejects invalid, replayed, cross-host, wrong-action and expired Siteverify results", async (t) => {
  let overrides: object = {};
  t.mock.method(globalThis, "fetch", async () => upstream(overrides));
  const deadline = new AbortController().signal;
  for (overrides of [
    { success: false }, { success: false, "error-codes": ["timeout-or-duplicate"] },
    { hostname: "another.example" }, { action: "other" },
    { challenge_ts: new Date(Date.now() - 301_000).toISOString() },
    { challenge_ts: new Date(Date.now() + 30_000).toISOString() },
  ]) assert.equal(await verifyTurnstile("fixture", config, deadline), "invalid");
  assert.equal(await verifyTurnstile("fixture", config, deadline, AbortSignal.abort()), "timeout");
});

test("replay, upstream rejection and verification exhaustion never issue a cookie", async (t) => {
  production(t);
  let reason: string | null = "verification_replayed";
  let siteverify = 0;
  t.mock.method(globalThis, "fetch", async (url: string | URL) => {
    if (String(url).endsWith("/user")) return Response.json(accountUser);
    if (String(url).endsWith("/siteverify")) {
      siteverify++;
      return upstream({ success: false });
    }
    return Response.json({ reason, reset_at: reason === "verification_limit" ? resetAt : null });
  });
  for (const [code, expected] of [["verification_replayed", 409], ["verification_limit", 429], [null, 403]] as const) {
    reason = code;
    const result = await POST(request({ token: "fixture" }));
    assert.equal(result.status, expected);
    assert.equal(result.headers.get("Set-Cookie"), null);
    if (result.status === 429) assert.equal((await result.json()).error.resetAt, resetAt);
  }
  assert.equal(siteverify, 1);
});

test("loopback session and quota work without Turnstile configuration", async (t) => {
  const original = process.env;
  process.env = {
    NODE_ENV: "development", TRADE_LOCAL_DEV_PORT: "3000", TRADE_LOCAL_GUEST_SECRET: "aa".repeat(32),
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "reader", SUPABASE_SERVICE_ROLE_KEY: "fixture-local-key",
  };
  t.after(() => { process.env = original; });
  t.mock.method(globalThis, "fetch", async (url: string | URL, init?: RequestInit) => {
    if (String(url).endsWith("/user")) return Response.json(accountUser);
    assert.match(String(url), /\/read_account_ai_quota$/);
    const args = JSON.parse(String(init?.body));
    assert.equal(args.p_pool, "local");
    assert.equal(args.p_guest, accountSubject);
    return Response.json(quota);
  });
  const route = new NextRequest("http://localhost:3000/api/guest/session", { headers: { host: "localhost:3000", cookie: accountCookie() } });
  const response = await GET(route);
  assert.deepEqual(await response.json(), { state: "ready", quota: quota.daily });
  assert.equal(response.headers.get("Set-Cookie"), null);
});

const testTokenizer = process.env.REGULATION_E5_TOKENIZER;
test("the production route meters semantic work against the fixed namespace and falls back safely", {
  skip: !testTokenizer,
}, async (t) => {
  production(t);
  Object.assign(process.env, {
    REGULATION_PRODUCTION_PINECONE_KEY: "fixture-prod-key",
    REGULATION_E5_TOKENIZER: testTokenizer,
    PINECONE_PLAN: "starter",
  });
  const issued = guestSessionCookie({ ...newGuestSession(), guestId: accountSubject }, guestSessionConfiguration()!);
  const cookie = `${issued.name}=${issued.value}`;
  const calls: string[] = [];
  let failProvider = false;
  let rejectProviderKey = false;
  let stallProvider = false;
  let approved = true;
  const vector = Array<number>(1024).fill(0.125);
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const parsed = new URL(input instanceof Request ? input.url : input);
    const name = parsed.pathname.split("/").at(-1)!;
    if (name === "user") return Response.json(accountUser);
    calls.push(name);
    const data = init?.body ? JSON.parse(String(init.body)) : {};
    if (parsed.hostname.endsWith(".pinecone.io")) {
      assert.equal(new Headers(init?.headers).get("Api-Key"), "fixture-prod-key");
      if (parsed.pathname.startsWith("/models/")) return Response.json({
        model: "multilingual-e5-large", type: "embed", vector_type: "dense", default_dimension: 1024,
        supported_parameters: [], supported_metrics: ["cosine"], supported_on: ["standalone_inference"], max_batch_size: 96,
      });
      if (parsed.pathname.startsWith("/indexes/") && rejectProviderKey) return Response.json({ message: "fixture" }, { status: 401 });
      if (parsed.pathname.startsWith("/indexes/")) return Response.json({
        name: "fixture-index", host: "fixture.svc.pinecone.io", status: { ready: true, state: "Ready" },
        schema: { fields: { _values: { type: "dense_vector", metric: "cosine", dimension: 1024 } } },
        deployment: { deployment_type: "managed", cloud: "aws", region: "us-east-1" },
        read_capacity: { mode: "OnDemand" },
      });
      if (name === "embed") {
        assert.equal(data.parameters.input_type, "query");
        assert.ok(calls.includes("reserve_embedding"));
        if (stallProvider) {
          const signal = init?.signal;
          signal?.throwIfAborted();
          return await new Promise<never>((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason), { once: true }));
        }
        if (failProvider) return Response.json({ message: "fixture" }, { status: 400 });
        return Response.json({ model: "multilingual-e5-large", vector_type: "dense", usage: { total_tokens: 7 },
          data: [{ vector_type: "dense", values: vector }] });
      }
      assert.equal(name, "query");
      assert.ok(calls.includes("reserve_query"));
      assert.equal(data.namespace, "indonesia-export-regulations-prod");
      assert.deepEqual(data.filter.revision_key, { $in: ["public-revision"] });
      return Response.json({ matches: [], usage: { read_units: 1 } });
    }
    if (name === "reserve_account_ai_provider") {
      calls.push(data.p_amounts.embedding_calls ? "reserve_embedding" : "reserve_query");
      return Response.json({ reason: null, reset_at: resetAt });
    }
    if (name === "admit_account_ai") return Response.json({ reason: null, reset_at: null, quota: freeAccountQuota(resetAt, 1) });
    if (name === "release_public_ai" || name === "restore_account_ai" || name === "record_account_ai_provider") return Response.json(null);
    if (name === "regulation_vector_publications") {
      assert.equal(parsed.searchParams.get("namespace"), "eq.indonesia-export-regulations-prod");
      return Response.json(approved ? [{ indexing_version: "vectors-1", revisions: ["public-revision"], chunk_ids: [] }] : []);
    }
    assert.notEqual(name, "reserve_regulation_search_usage");
    return Response.json([]);
  });

  const run = () => ask(request({ cookie, query: "What export paperwork is needed?" }));
  const initial = await run();
  assert.equal(initial.status, 200);
  assert.equal((await initial.json()).retrieval, "hybrid", calls.join(", "));
  assert.equal(calls.filter((name) => name === "record_account_ai_provider").length, 2);
  failProvider = true;
  assert.equal((await (await run()).json()).retrieval, "keyword");
  failProvider = false;
  stallProvider = true;
  const nativeTimeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    if (ms !== 8_000) return nativeTimeout(ms);
    const timer = new AbortController();
    setTimeout(() => timer.abort(), 120);
    return timer.signal;
  });
  assert.equal((await (await run()).json()).retrieval, "keyword");
  assert.equal(calls.filter((name) => name === "record_public_ai_event").length, 2);
  approved = false;
  calls.length = 0;
  assert.equal((await run()).status, 503);
  assert.ok(!calls.includes("embed") && !calls.includes("query"));
  approved = true;
  rejectProviderKey = true;
  stallProvider = false;
  assert.equal((await run()).status, 503);
  for (const key of ["REGULATION_SEARCH_SUPABASE_JWT", "REGULATION_PRODUCTION_PINECONE_KEY", "REGULATION_E5_TOKENIZER"]) {
    const original = process.env[key];
    delete process.env[key];
    calls.length = 0;
    assert.equal((await run()).status, 503);
    assert.deepEqual(calls, []);
    process.env[key] = original;
  }
  process.env.PUBLIC_AI_GEMINI_CALLS = "0";
  assert.equal((await run()).status, 503);
  delete process.env.PUBLIC_AI_GEMINI_CALLS;
  const hostile = new NextRequest(`https://${host}/api/regulations/ask`, {
    method: "POST", headers: request({ cookie, query: "export" }).headers,
    body: JSON.stringify({ query: "export", namespace: "indonesia-export-regulations-dev", topK: 500 }),
  });
  calls.length = 0;
  assert.equal((await ask(hostile)).status, 400);
  assert.ok(!calls.includes("embed") && !calls.includes("query"));
});

test("a Turnstile timeout returns 504, records failure, and issues no cookie", async (t) => {
  production(t);
  const timeout = new AbortController();
  const nativeTimeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (ms: number) => ms === 4_000 ? timeout.signal : nativeTimeout(ms));
  const reported: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL, init?: RequestInit) => {
    if (String(url).endsWith("/user")) return Response.json(accountUser);
    if (String(url).endsWith("/siteverify")) {
      const failed = new Promise<never>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason), { once: true }));
      timeout.abort();
      return failed;
    }
    if (String(url).endsWith("/record_public_ai_event")) {
      reported.push(JSON.parse(String(init?.body)).p_event);
      return Response.json(null);
    }
    assert.ok(String(url).endsWith("/reserve_guest_verification"));
    return Response.json({ reason: null, reset_at: null, quota: freeAccountQuota(resetAt, 1) });
  });
  const response = await POST(request({ token: "fixture" }));
  assert.equal(response.status, 504);
  assert.equal(response.headers.has("Set-Cookie"), false);
  assert.deepEqual(reported, ["failed_turnstile"]);
});
