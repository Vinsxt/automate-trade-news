import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { securityEvent } from "../ai/security-events";
import { localDevelopmentAccess } from "../local-development";

const day = 86_400;
const lifetime = 7 * day;
const version = "v1";
const validSecret = (value: string) => value.length === 64 && /^[0-9a-f]+$/i.test(value);

type GuestSession = {
  guestId: string;
  issuedAt: number;
  expiresAt: number;
};

export function guestSessionConfiguration(localHttp = false) {
  const secure = !localHttp || process.env.NODE_ENV !== "development";
  const active = process.env.GUEST_SESSION_SECRET || (secure ? undefined : process.env.TRADE_LOCAL_GUEST_SECRET);
  const previous = process.env.GUEST_SESSION_PREVIOUS_SECRET;
  if (!active || !validSecret(active) || (previous && !validSecret(previous))) return null;
  return {
    active: Buffer.from(active, "hex"),
    previous: previous ? Buffer.from(previous, "hex") : undefined,
    name: secure ? "__Host-trade-guest" : "trade-guest-dev",
    secure,
  };
}

type Configuration = NonNullable<ReturnType<typeof guestSessionConfiguration>>;
const timestamp = () => Math.floor(Date.now() / 1000);
export function newGuestSession(now = timestamp()): GuestSession {
  return { guestId: randomBytes(16).toString("hex"), issuedAt: now, expiresAt: now + lifetime };
}
const sign = (name: string, payload: string, key: Buffer) =>
  createHmac("sha256", key).update(`${name}.${payload}`).digest("base64url");

export function verifyGuestSession(value: string, config: Configuration, now = timestamp()) {
  const match = /^(v1)\.([0-9a-f]{32})\.([1-9]\d{0,14})\.([1-9]\d{0,14})\.([A-Za-z0-9_-]{43})$/.exec(value);
  if (!match || match[0] !== value) return null;
  const [, format, guestId, issued, expires, encodedSignature] = match;
  const supplied = Buffer.from(encodedSignature, "ascii");
  const payload = [format, guestId, issued, expires].join(".");
  const matches = (key: Buffer) => timingSafeEqual(supplied, Buffer.from(sign(config.name, payload, key), "ascii"));
  const current = matches(config.active);
  if (!current && (!config.previous || !matches(config.previous))) return null;

  const issuedAt = Number(issued);
  const expiresAt = Number(expires);
  if (issuedAt > now || expiresAt <= now || expiresAt - issuedAt !== lifetime) return null;
  return { guest: { guestId, issuedAt, expiresAt }, signedWithPrevious: !current };
}

export function guestSessionCookie(guest: GuestSession, config: Configuration) {
  const payload = [version, guest.guestId, guest.issuedAt, guest.expiresAt].join(".");
  return {
    name: config.name,
    value: `${payload}.${sign(config.name, payload, config.active)}`,
    httpOnly: true,
    secure: config.secure,
    sameSite: "lax" as const,
    path: "/",
    expires: new Date(guest.expiresAt * 1000),
  };
}

export function localGuestSession(request: NextRequest, replaceInvalid = false, now = timestamp()) {
  const denied = localDevelopmentAccess(request);
  if (denied) return { denied };
  const config = guestSessionConfiguration(true);
  if (!config) return { denied: 503 as const };

  const value = request.cookies.get(config.name)?.value;
  const verified = value === undefined ? null : verifyGuestSession(value, config, now);
  if (!verified) {
    if (value !== undefined) securityEvent("invalid_session", { pool: "local" });
    if (value !== undefined && !replaceInvalid) return { denied: 401 as const };
    const guest = newGuestSession(now);
    securityEvent("guest_session_created", { pool: "local" });
    return { denied: null, guest, cookie: guestSessionCookie(guest, config) };
  }

  const renew = verified.guest.expiresAt - now <= day;
  const guest = renew ? { ...verified.guest, issuedAt: now, expiresAt: now + lifetime } : verified.guest;
  const cookie = renew || verified.signedWithPrevious ? guestSessionCookie(guest, config) : undefined;
  return { denied: null, guest, cookie };
}
