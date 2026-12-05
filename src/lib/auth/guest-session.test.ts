import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { NextRequest, NextResponse } from "next/server";
import { handleIngestionRequest } from "../api/ingestion-handler";
import { guestSessionConfiguration, guestSessionCookie, localGuestSession, verifyGuestSession } from "./guest-session";

const now = 1_800_000_000;
const day = 86_400;
const tokenName = "trade-guest-dev";
function useEnvironment(t: TestContext, env: NodeJS.ProcessEnv) {
  const original = process.env;
  process.env = env;
  t.after(() => { process.env = original; });
}
const local = (value?: string, time = now, replaceInvalid = false) =>
  localGuestSession(new NextRequest("http://localhost:3000/regulations", {
    headers: { host: "localhost:3000", ...(value !== undefined && { cookie: `${tokenName}=${value}` }) },
  }), replaceInvalid, time);

test("loopback guests receive random identities, reuse cookies, and renew without changing identity", (t) => {
  useEnvironment(t, {
    NODE_ENV: "development", TRADE_LOCAL_DEV_PORT: "3000", TRADE_LOCAL_GUEST_SECRET: "ab".repeat(32),
  });
  const initial = local();
  assert.ok(initial.cookie);
  assert.ok(initial.guest);
  assert.match(initial.guest.guestId, /^[0-9a-f]{32}$/);
  assert.notEqual(local().guest?.guestId, initial.guest.guestId);
  assert.deepEqual(verifyGuestSession(initial.cookie.value, guestSessionConfiguration(true)!, now)?.guest, initial.guest);
  assert.deepEqual(local(initial.cookie.value), { denied: null, guest: initial.guest, cookie: undefined });

  const renewed = local(initial.cookie.value, now + 6 * day);
  assert.equal(renewed.guest?.guestId, initial.guest.guestId);
  assert.equal(renewed.guest?.issuedAt, now + 6 * day);
  assert.equal(renewed.guest?.expiresAt, now + 13 * day);
  assert.ok(renewed.cookie);
});

test("invalid, altered and expired cookies cannot establish guest identity", (t) => {
  useEnvironment(t, {
    NODE_ENV: "development", TRADE_LOCAL_DEV_PORT: "3000", TRADE_LOCAL_GUEST_SECRET: "ab".repeat(32),
  });
  const initial = local();
  assert.ok(initial.cookie);
  const value = initial.cookie.value;
  const changeLastCharacter = value.slice(0, -1) + (value.endsWith("A") ? "B" : "A");
  const alteredGuest = value.replace(/v1\.[0-9a-f]{32}/, `v1.${"00".repeat(16)}`);
  for (const tampered of [changeLastCharacter, alteredGuest, value.replace("v1.", "v2."), value + "%0A", ""]) {
    assert.deepEqual(local(tampered), { denied: 401 });
  }
  assert.deepEqual(local(value, now + 7 * day), { denied: 401 });
  assert.deepEqual(local(value, now - 1), { denied: 401 });
  const replacement = local(changeLastCharacter, now, true);
  assert.ok(replacement.cookie);
  assert.notEqual(replacement.guest?.guestId, initial.guest?.guestId);
});

test("rotation re-signs a verified active guest without extending its lifetime", (t) => {
  useEnvironment(t, {
    NODE_ENV: "development", TRADE_LOCAL_DEV_PORT: "3000", GUEST_SESSION_SECRET: "ab".repeat(32),
  });
  const initial = local();
  assert.ok(initial.cookie);
  process.env.GUEST_SESSION_PREVIOUS_SECRET = process.env.GUEST_SESSION_SECRET;
  process.env.GUEST_SESSION_SECRET = "cd".repeat(32);
  const rotated = local(initial.cookie.value);
  assert.ok(rotated.cookie);
  assert.notEqual(rotated.cookie.value, initial.cookie.value);
  assert.deepEqual(rotated.guest, initial.guest);
  delete process.env.GUEST_SESSION_PREVIOUS_SECRET;
  assert.deepEqual(local(initial.cookie.value), { denied: 401 });
  assert.deepEqual(local(rotated.cookie.value).guest, initial.guest);
});

test("production requires a configured secret and neither production nor previews auto-issue", (t) => {
  useEnvironment(t, {
    NODE_ENV: "production", TRADE_LOCAL_DEV_PORT: "3000", TRADE_LOCAL_GUEST_SECRET: "ab".repeat(32),
  });
  assert.equal(guestSessionConfiguration(), null);
  assert.equal(guestSessionConfiguration(true), null);
  assert.deepEqual(local(), { denied: 503 });
  process.env.GUEST_SESSION_SECRET = "short";
  assert.equal(guestSessionConfiguration(), null);
  process.env.GUEST_SESSION_SECRET = "ab".repeat(32);
  const production = guestSessionConfiguration();
  assert.ok(production);
  assert.equal(guestSessionConfiguration(true)?.secure, true);
  assert.deepEqual(local(), { denied: 503 });

  process.env = { ...process.env, NODE_ENV: "development", VERCEL_ENV: "preview" };
  assert.deepEqual(local(), { denied: 503 });
  delete process.env.VERCEL_ENV;
  const initial = local();
  assert.ok(initial.guest);
  assert.ok(initial.cookie);
  const productionCookie = guestSessionCookie(initial.guest, production);
  assert.equal(verifyGuestSession(initial.cookie.value, production, now), null);
  assert.deepEqual(verifyGuestSession(productionCookie.value, production, now)?.guest, initial.guest);
  for (const cookie of [initial.cookie, productionCookie]) {
    const response = NextResponse.next();
    response.cookies.set(cookie);
    const header = response.headers.get("set-cookie") ?? "";
    assert.match(header, /; Path=\//);
    assert.match(header, /; Expires=/);
    assert.match(header, /; HttpOnly/);
    assert.match(header, /; SameSite=lax/i);
    assert.doesNotMatch(header, /; Domain=/i);
    if (cookie === initial.cookie) {
      assert.match(header, /^trade-guest-dev=/);
      assert.doesNotMatch(header, /; Secure/);
    } else {
      assert.match(header, /^__Host-trade-guest=/);
      assert.match(header, /; Secure/);
    }
  }
});

test("a verified guest cookie supplies no operator authorization", async (t) => {
  useEnvironment(t, {
    NODE_ENV: "development", TRADE_LOCAL_DEV_PORT: "3000", TRADE_LOCAL_GUEST_SECRET: "ab".repeat(32),
    INGEST_ADMIN_TOKEN: "test-only-operator-token",
  });
  const session = local();
  assert.ok(session.cookie);
  const response = await handleIngestionRequest(new Request("http://localhost/api/admin/ingest", {
    method: "POST", headers: { "content-type": "application/json", cookie: `${tokenName}=${session.cookie.value}` },
    body: JSON.stringify({ periods: ["2025"] }),
  }), async () => assert.fail("guest must not start ingestion"));
  assert.equal(response.status, 401);
});
