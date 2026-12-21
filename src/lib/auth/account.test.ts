import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { GET as action, POST as logout } from "../../app/auth/route";
import { GET as callback } from "../../app/auth/callback/route";
import { accountOrigin, accountRequest } from "./account";
import { accountCookie, accountSubject, accountUser } from "../../../tests/fixtures/account";

function configure(t: TestContext, hosted = false) {
  const original = process.env;
  process.env = {
    NODE_ENV: hosted ? "production" : "development",
    TRADE_LOCAL_DEV_PORT: "3000",
    ACCOUNT_AUTH_ORIGIN: "https://export.example",
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture-reader",
  };
  t.after(() => { process.env = original; });
}

const request = (path: string, options?: RequestInit) => new Request(`http://localhost:3000${path}`, {
  ...options, headers: { host: "localhost:3000", ...options?.headers },
});

test("Google sign-in creates an HTTP-only PKCE verifier and uses a fixed callback", async (t) => {
  configure(t);
  const login = await action(request("/auth"));
  assert.equal(login.status, 303);
  const target = new URL(login.headers.get("location")!);
  assert.equal(target.origin, "https://example.supabase.co");
  assert.equal(target.searchParams.get("provider"), "google");
  assert.equal(target.searchParams.get("redirect_to"), "http://localhost:3000/auth/callback");
  assert.equal(target.searchParams.get("code_challenge_method"), "s256");
  assert.match(login.headers.get("set-cookie") ?? "", /code-verifier=.*HttpOnly.*SameSite=lax/i);
  assert.doesNotMatch(login.headers.get("set-cookie") ?? "", /; Secure/i);
  assert.equal((await action(request("/auth", { headers: { "sec-fetch-site": "cross-site" } }))).status, 403);
  assert.equal((await logout(request("/auth", {
    method: "POST", headers: { origin: "https://wrong.example" }, body: new URLSearchParams({ action: "logout" }),
  }))).status, 403);
});

test("callback ignores open redirects and requires the PKCE verifier", async (t) => {
  configure(t);
  let called = false;
  t.mock.method(globalThis, "fetch", async () => { called = true; return Response.json({}); });
  const failed = await callback(request("/auth/callback?code=fixture&next=https://wrong.example", {
    headers: { "sec-fetch-site": "cross-site" },
  }));
  assert.equal(failed.headers.get("location"), "http://localhost:3000/account?error=callback");
  assert.equal(called, false);
});

test("only an Auth-verified non-anonymous Google session supplies an account identity", async (t) => {
  configure(t);
  let user: object = accountUser;
  let valid = true;
  t.mock.method(globalThis, "fetch", async (input: string | URL, init?: RequestInit) => {
    assert.match(String(input), /\/auth\/v1\/user$/);
    assert.match(new Headers(init?.headers).get("authorization") ?? "", /^Bearer fixture-/);
    return valid ? Response.json(user) : Response.json({ message: "invalid session" }, { status: 401 });
  });
  assert.equal(await accountRequest(request("/api/guest/session")).subject(), null);
  for (const token of ["fixture-device-one", "fixture-device-two"]) {
    assert.equal(await accountRequest(request("/api/guest/session", { headers: { cookie: accountCookie(false, token) } })).subject(), accountSubject);
  }
  user = { ...accountUser, is_anonymous: true };
  assert.equal(await accountRequest(request("/api/guest/session", { headers: { cookie: accountCookie() } })).subject(), null);
  user = { ...accountUser, identities: [{ provider: "email" }] };
  assert.equal(await accountRequest(request("/api/guest/session", { headers: { cookie: accountCookie() } })).subject(), null);
  valid = false;
  assert.equal(await accountRequest(request("/api/guest/session", { headers: { cookie: accountCookie() } })).subject(), null);
});

test("hosted accounts use secure host-only cookies and refuse caller-supplied origins", async (t) => {
  configure(t, true);
  assert.equal(accountOrigin(new Request("https://wrong.example/auth", { headers: {
    host: "wrong.example", "x-forwarded-host": "export.example",
  } })), null);
  const login = await action(new Request("https://export.example/auth", {
    headers: { host: "export.example" },
  }));
  const cookie = login.headers.get("set-cookie") ?? "";
  assert.match(cookie, /\b__Host-trade-account-code-verifier=/);
  assert.match(cookie, /; Path=\//);
  assert.match(cookie, /; Secure/i);
  assert.match(cookie, /; HttpOnly/i);
  assert.doesNotMatch(cookie, /; Domain=/i);
  assert.match(cookie, /Max-Age=600/i);
});
