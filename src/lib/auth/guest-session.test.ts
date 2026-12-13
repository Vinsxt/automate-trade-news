import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { POST as retiredIngestion } from "../../app/api/admin/ingest/route";
import { guestSessionConfiguration, guestSessionCookie, newGuestSession, verifyGuestSession } from "./guest-session";

const now = 1_800_000_000;
const lifetime = 7 * 86_400;
function configured(t: TestContext) {
  const original = process.env;
  process.env = { NODE_ENV: "production", GUEST_SESSION_SECRET: "ab".repeat(32) };
  t.after(() => { process.env = original; });
  return guestSessionConfiguration()!;
}

test("human verification proof is host-only, secure, signed and expires", (t) => {
  const config = configured(t);
  const proof = newGuestSession(now);
  const cookie = guestSessionCookie(proof, config);
  assert.equal(cookie.name, "__Host-trade-guest");
  assert.equal(cookie.path, "/");
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.secure, true);
  assert.equal(cookie.sameSite, "lax");
  assert.deepEqual(verifyGuestSession(cookie.value, config, now)?.guest, proof);
  assert.equal(verifyGuestSession(cookie.value, config, now + lifetime), null);
  assert.equal(verifyGuestSession(cookie.value, config, now - 1), null);
  for (const altered of [
    cookie.value.replace("v1.", "v2."),
    cookie.value.replace(proof.guestId, "00".repeat(16)),
    cookie.value + "%0A",
  ]) assert.equal(verifyGuestSession(altered, config, now), null);
});

test("rotation re-signs a verified proof without extending its lifetime", (t) => {
  const config = configured(t);
  const proof = newGuestSession(now);
  const cookie = guestSessionCookie(proof, config);
  process.env.GUEST_SESSION_PREVIOUS_SECRET = process.env.GUEST_SESSION_SECRET;
  process.env.GUEST_SESSION_SECRET = "cd".repeat(32);
  const current = guestSessionConfiguration()!;
  assert.equal(verifyGuestSession(cookie.value, current, now)?.signedWithPrevious, true);
  const resigned = guestSessionCookie(proof, current);
  delete process.env.GUEST_SESSION_PREVIOUS_SECRET;
  assert.equal(verifyGuestSession(cookie.value, guestSessionConfiguration()!, now), null);
  assert.deepEqual(verifyGuestSession(resigned.value, guestSessionConfiguration()!, now)?.guest, proof);
  delete process.env.GUEST_SESSION_SECRET;
  assert.equal(guestSessionConfiguration(), null);
});

test("the HTTP ingestion tombstone stays closed with a verified human cookie", (t) => {
  const proof = guestSessionCookie(newGuestSession(), configured(t));
  const request = new Request("http://localhost/api/admin/ingest", {
    method: "POST", headers: { cookie: `${proof.name}=${proof.value}` },
  });
  const handler: (request: Request) => Response = retiredIngestion;
  assert.equal(handler(request).status, 410);
});
