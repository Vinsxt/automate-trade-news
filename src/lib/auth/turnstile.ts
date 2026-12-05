import "server-only";

import { isIP } from "node:net";
import { z } from "zod";
import { publicAiOrigin } from "../api/request";
import { guestSessionConfiguration } from "./guest-session";

export const turnstileAction = "guest_session";
const dummyKey = /^[123]x0+[A-Z]{2}$/i;
const key = z.string().regex(/^[A-Za-z0-9_-]{10,100}$/).refine((value) => !dummyKey.test(value));

export function turnstileConfiguration() {
  const origin = publicAiOrigin();
  const siteKey = key.safeParse(process.env.TURNSTILE_SITE_KEY);
  const secret = key.safeParse(process.env.TURNSTILE_SECRET_KEY);
  const cookies = guestSessionConfiguration();
  if (!origin || !cookies || !siteKey.success || !secret.success) return null;
  const hostname = origin.hostname;
  if (!hostname.includes(".") || hostname.endsWith(".localhost") || hostname.endsWith(".") || isIP(hostname)) return null;
  return { hostname, siteKey: siteKey.data, secret: secret.data, cookies };
}

const verified = z.object({
  success: z.literal(true), hostname: z.string(), action: z.literal(turnstileAction),
  challenge_ts: z.iso.datetime({ offset: true }),
});

export async function verifyTurnstile(
  token: string,
  config: Pick<NonNullable<ReturnType<typeof turnstileConfiguration>>, "hostname" | "secret">,
  requestSignal: AbortSignal,
  deadline = AbortSignal.timeout(4_000),
) {
  const signal = AbortSignal.any([requestSignal, deadline]);
  try {
    signal.throwIfAborted();
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", cache: "no-store", redirect: "error", signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: config.secret, response: token }),
    });
    if (!response.ok) return "unavailable";
    const raw: unknown = await response.json();
    signal.throwIfAborted();
    const result = verified.safeParse(raw);
    if (!result.success || result.data.hostname !== config.hostname) return "invalid";
    const age = Date.now() - Date.parse(result.data.challenge_ts);
    return age >= -10_000 && age <= 300_000 ? "verified" : "invalid";
  } catch {
    return deadline.aborted ? "timeout" : "unavailable";
  }
}
