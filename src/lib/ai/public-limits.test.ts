import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { networkAddress, publicRequestContext, withPublicAi } from "./public-limits";

import { accountCookie, accountSubject, accountUser, freeAccountQuota } from "../../../tests/fixtures/account";

const reset = "2099-01-02T00:00:00+00:00";
const request = (headers: HeadersInit = {}) => new Request("http://localhost:3000/api/ai/freight-quote", {
  headers: { host: "localhost:3000", cookie: accountCookie(), ...headers }, method: "POST",
});
function local(t: TestContext) {
  const original = process.env;
  process.env = {
    NODE_ENV: "development", TRADE_LOCAL_DEV_PORT: "3000", TRADE_LOCAL_GUEST_SECRET: "aa".repeat(32),
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-reader", SUPABASE_SERVICE_ROLE_KEY: "test-local-key",
  };
  t.after(() => { process.env = original; });
}

function rpc(t: TestContext, reply: (name: string, body?: Record<string, unknown>) => Response) {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    const name = new URL(url instanceof Request ? url.url : url).pathname.split("/").at(-1)!;
    if (name === "user") return Response.json(accountUser);
    calls.push(name);
    return reply(name, init?.body ? JSON.parse(String(init.body)) : undefined);
  });
  return calls;
}
const admit = (name = "admit_account_ai") => name === "restore_account_ai"
  ? Response.json(freeAccountQuota(reset))
  : Response.json({ reason: null, reset_at: null, quota: freeAccountQuota(reset, 1) });

test("normalizes mapped addresses and IPv6 /64, and ignores caller-supplied local IP identities", (t) => {
  local(t);
  assert.equal(networkAddress("::ffff:192.0.2.1"), "192.0.2.1");
  assert.equal(networkAddress("2001:0db8:42:10::dead"), networkAddress("2001:db8:42:10::1"));
  assert.notEqual(networkAddress("2001:db8:42:11::1"), networkAddress("2001:db8:42:10::1"));
  assert.equal(networkAddress("192.0.2.1, 192.0.2.2"), null);
  const first = publicRequestContext(request({ "x-vercel-forwarded-for": "192.0.2.1" }), accountSubject);
  const second = publicRequestContext(request({ "x-vercel-forwarded-for": "192.0.2.2" }), accountSubject);
  assert.equal(first.denied, null);
  assert.equal(second.denied, null);
  assert.equal(first.subject, second.subject);
  assert.equal(first.ip, second.ip);
  process.env = { ...process.env, NODE_ENV: "production", PUBLIC_AI_ENABLED: "true" };
  assert.equal(publicRequestContext(request({ "x-vercel-forwarded-for": "192.0.2.1" }), accountSubject).denied, 503);
});

test("kill switch and failed admission prevent any expensive work", async (t) => {
  local(t);
  const calls = rpc(t, () => Response.json({ message: "database outage" }, { status: 503 }));
  const work = async () => assert.fail("must not invoke expensive work");
  process.env.PUBLIC_AI_ENABLED = "false";
  assert.equal((await withPublicAi(request(), work)).status, 503);
  assert.deepEqual(calls, []);
  delete process.env.PUBLIC_AI_ENABLED;
  assert.equal((await withPublicAi(request(), work)).status, 503);
  assert.deepEqual(calls, ["admit_account_ai", "restore_account_ai", "restore_account_ai", "release_public_ai"]);
});

test("each request is admitted before cached work, and provider failures release the lease", async (t) => {
  local(t);
  const calls = rpc(t, (name) => name === "reserve_account_ai_provider"
    ? Response.json({ reason: null, reset_at: reset }) : admit(name));
  assert.equal((await withPublicAi(request(), async () => Response.json({ state: "cache" }))).status, 200);
  assert.deepEqual(calls, ["admit_account_ai", "release_public_ai"]);
  const failed = await withPublicAi(request(), async (budget) => {
    await budget.reserve({ gemini_calls: 1 });
    throw new Error("provider offline");
  });
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get("X-Research-Restored"), "true");
  assert.equal(failed.headers.get("X-Research-Remaining"), "5");
  assert.deepEqual(calls.slice(2), ["admit_account_ai", "reserve_account_ai_provider", "restore_account_ai", "release_public_ai"]);
});

test("returns database reset and Retry-After for admission or provider capacity", async (t) => {
  local(t);
  let visitorAllowed = false;
  const calls = rpc(t, (name) => {
    if (name === "admit_account_ai" && !visitorAllowed) return Response.json({ reason: "global_day", reset_at: reset });
    if (name === "reserve_account_ai_provider") return Response.json({ reason: "provider_capacity", reset_at: reset });
    return admit(name);
  });
  const response = await withPublicAi(request(), async () => assert.fail("capacity exhausted"));
  assert.equal(response.status, 429);
  assert.deepEqual((await response.json()).error, { code: "global_day", resetAt: reset });
  assert.ok(Number(response.headers.get("Retry-After")) > 0);
  visitorAllowed = true;
  const provider = await withPublicAi(request(), async (budget) => {
    await budget.reserve({ gemini_calls: 1 }).catch(() => {});
    return Response.json({ state: "fallback" });
  });
  assert.equal(provider.status, 429);
  assert.equal((await provider.json()).error.code, "provider_capacity");
  assert.deepEqual(calls, ["admit_account_ai", "admit_account_ai", "reserve_account_ai_provider", "restore_account_ai", "release_public_ai"]);
});

test("optional Gemini capacity preserves one admission and still fails closed on meter errors", async (t) => {
  local(t);
  let outage = false;
  const calls = rpc(t, (name) => name === "reserve_account_ai_provider"
    ? outage ? Response.json({ message: "database outage" }, { status: 503 })
      : Response.json({ reason: "provider_capacity", reset_at: reset })
    : admit(name));
  const run = (budget: Parameters<Parameters<typeof withPublicAi>[1]>[0]) => {
    return assert.rejects(budget.reserve({ gemini_calls: 1 }, true)).then(() => Response.json({ state: "fallback" }));
  };
  assert.equal((await withPublicAi(request(), run)).status, 200);
  outage = true;
  assert.equal((await withPublicAi(request(), run)).status, 503);
  assert.deepEqual(calls, [
    "admit_account_ai", "reserve_account_ai_provider", "release_public_ai",
    "admit_account_ai", "reserve_account_ai_provider", "restore_account_ai", "release_public_ai",
  ]);
});

test("loopback quota overrides do not become production quota arguments", async (t) => {
  local(t);
  process.env.PUBLIC_AI_LOCAL_GUEST_ACTIVE = "3";
  const payloads: Record<string, unknown>[] = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).endsWith("/user")) return Response.json(accountUser);
    if (String(url).endsWith("/admit_account_ai")) payloads.push(JSON.parse(String(init?.body)));
    return admit();
  });
  const work = async () => Response.json({ state: "cache" });
  assert.equal((await withPublicAi(request(), work)).status, 200);
  const { guestSessionConfiguration, guestSessionCookie } = await import("../auth/guest-session");
  process.env = { ...process.env, NODE_ENV: "production", PUBLIC_AI_ENABLED: "true", VERCEL: "1",
    VERCEL_ENV: "production", PUBLIC_AI_TRUST_VERCEL: "true", PUBLIC_AI_ORIGIN: "https://trade.example", ACCOUNT_AUTH_ORIGIN: "https://trade.example",
    PUBLIC_AI_IP_SECRET: "bb".repeat(32), GUEST_SESSION_SECRET: "cc".repeat(32),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-reader-key",
    TURNSTILE_SITE_KEY: "site_fixture_live", TURNSTILE_SECRET_KEY: "secret_fixture_live",
    PUBLIC_AI_SUPABASE_JWT: `header.${Buffer.from(JSON.stringify({ role: "public_ai_runtime", exp: 4_000_000_000 })).toString("base64url")}.signature`,
  };
  const now = Math.floor(Date.now() / 1000);
  const cookie = guestSessionCookie({ guestId: accountSubject, issuedAt: now, expiresAt: now + 7 * 86_400 }, guestSessionConfiguration()!);
  const hosted = new Request("https://trade.example/api/ai/freight-quote", {
    method: "POST", headers: { host: "trade.example", origin: "https://trade.example", "x-vercel-forwarded-for": "192.0.2.1",
      cookie: `${accountCookie(true)}; ${cookie.name}=${cookie.value}` },
  });
  assert.equal((await withPublicAi(hosted, work)).status, 200);
  assert.deepEqual(payloads.map(payload => [payload.p_pool, payload.p_guest_day, payload.p_guest_active]),
    [["local", 5, 3], ["production", 5, 1]]);
  process.env.VERCEL_ENV = "preview";
  assert.equal((await withPublicAi(hosted, work)).status, 503);
  assert.equal(payloads.length, 2);
});

test("the database determines provider tier and a provider outage with no usable result restores allowance", async (t) => {
  local(t);
  const calls = rpc(t, (name, body) => {
    if (name === "reserve_account_ai_provider") {
      assert.equal(body?.p_tier, "free");
      return Response.json({ reason: null, reset_at: reset });
    }
    return admit(name);
  });
  const response = await withPublicAi(request({ "x-plan": "pro" }), async (budget) => {
    await budget.reserve({ gemini_calls: 1 });
    budget.noUsableResult = true;
    return Response.json({ state: "insufficient_evidence" });
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("X-Research-Restored"), "true");
  assert.deepEqual(calls, ["admit_account_ai", "reserve_account_ai_provider", "restore_account_ai", "release_public_ai"]);
});
