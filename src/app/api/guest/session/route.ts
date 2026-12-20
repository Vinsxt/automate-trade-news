import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dailyResearchLimit, decisionSchema, productionGuestContext, publicRequestContext, recordProviderFailure, researchQuotaSchema } from "@/lib/ai/public-limits";
import { securityEvent } from "@/lib/ai/security-events";
import { readApiJson } from "@/lib/api/request";
import { guestSessionCookie, newGuestSession } from "@/lib/auth/guest-session";
import { accountRequest } from "@/lib/auth/account";
import { verifyTurnstile } from "@/lib/auth/turnstile";
import { localDevelopmentAccess } from "@/lib/local-development";
import { createPublicAiClient } from "@/lib/supabase/public-ai";

export const maxDuration = 20;

const bodySchema = z.object({ token: z.string().min(1).max(2048) }).strict();
type Cookie = ReturnType<typeof guestSessionCookie>;
function response(body: object, status = 200, cookie?: Cookie, resetAt?: string) {
  const headers: Record<string, string> = { "Cache-Control": "private, no-store" };
  if (resetAt) headers["Retry-After"] = String(Math.max(1, Math.ceil((Date.parse(resetAt) - Date.now()) / 1000)));
  const result = NextResponse.json(body, { status, headers });
  if (cookie) result.cookies.set(cookie);
  return result;
}

function verificationFailure(code: string, status: number, resetAt?: string) {
  securityEvent("verification_failed", { pool: "production", category: code });
  return response({ error: { code, ...(resetAt && { resetAt }) } }, status, undefined, resetAt);
}

async function ready(pool: "local" | "production", guest: string, signal: AbortSignal, cookie?: Cookie) {
  const result = await createPublicAiClient(pool).rpc("read_public_ai_guest_quota", {
    p_pool: pool, p_guest: guest, p_limit: dailyResearchLimit(pool),
  }).abortSignal(AbortSignal.any([signal, AbortSignal.timeout(3_000)]));
  if (result.error) throw new Error("research_quota_unavailable");
  return response({ state: "ready", quota: researchQuotaSchema.parse(result.data) }, 200, cookie);
}

export async function GET(request: NextRequest) {
  const account = accountRequest(request);
  return account.respond(await status(request, await account.subject()));
}

async function status(request: NextRequest, subject: string | null) {
  try {
    if (request.nextUrl.search) return response({ state: "unavailable" }, 400);
    if (localDevelopmentAccess(request) === null) {
      const context = publicRequestContext(request, subject);
      if (context.denied === null) return await ready("local", context.subject, request.signal, context.cookie);
      return response({ state: context.code === "sign_in_required" ? "sign_in_required" : "unavailable" });
    }
    const context = productionGuestContext(request, subject, true);
    if (context.denied === 403) return response({ state: "unavailable" }, 403);
    if (context.denied !== null) return response({ state: context.code === "sign_in_required" ? "sign_in_required" : "unavailable" });
    if (!context.session) {
      createPublicAiClient("production");
      dailyResearchLimit("production");
      return response({ state: "verification_required", siteKey: context.config.siteKey });
    }
    const { guest, signedWithPrevious } = context.session;
    return await ready("production", context.subject, request.signal,
      signedWithPrevious ? guestSessionCookie(guest, context.config.cookies) : undefined);
  } catch {
    return response({ state: "unavailable" });
  }
}

export async function POST(request: NextRequest) {
  const account = accountRequest(request);
  return account.respond(await verify(request, await account.subject()));
}

async function verify(request: NextRequest, subject: string | null) {
  try {
    const context = productionGuestContext(request, subject);
    if (context.denied !== null) return verificationFailure(context.code, context.denied);
    if (request.nextUrl.search) return verificationFailure("invalid_verification_request", 400);
    const input = await readApiJson(request);
    if (input.status) return verificationFailure("invalid_verification_request", input.status);
    const parsed = bodySchema.safeParse(input.body);
    if (!parsed.success) return verificationFailure("invalid_verification_request", 400);

    if (context.session) {
      const { guest, signedWithPrevious } = context.session;
      return await ready("production", context.subject, request.signal,
        signedWithPrevious ? guestSessionCookie(guest, context.config.cookies) : undefined);
    }

    const token = parsed.data.token;
    const db = createPublicAiClient("production");
    const reservation = await db.rpc("reserve_guest_verification", {
      p_ip: context.ip, p_token: createHash("sha256").update(token).digest("hex"),
    }).abortSignal(AbortSignal.any([request.signal, AbortSignal.timeout(3_000)]));
    if (reservation.error) throw new Error("verification_reservation_unavailable");
    const decision = decisionSchema.parse(reservation.data);
    if (decision.reason === "verification_limit" && decision.reset_at) {
      return verificationFailure(decision.reason, 429, decision.reset_at);
    }
    if (decision.reason === "verification_replayed") return verificationFailure(decision.reason, 409);
    if (decision.reason !== null) throw new Error("invalid_reservation_result");

    const verified = await verifyTurnstile(token, context.config, request.signal);
    if (verified === "invalid") return verificationFailure("verification_failed", 403);
    if ((verified === "timeout" || verified === "unavailable") && !request.signal.aborted) {
      await recordProviderFailure(db, "production", "turnstile", verified === "timeout" ? "timeout" : "upstream_error");
    }
    if (verified === "timeout") return verificationFailure("verification_timeout", 504);
    if (verified !== "verified") throw new Error("verification_unavailable");
    const guest = { ...newGuestSession(), guestId: context.subject };
    const issued = await ready("production", context.subject, request.signal, guestSessionCookie(guest, context.config.cookies));
    securityEvent("guest_session_created", { pool: "production" });
    return issued;
  } catch {
    return verificationFailure("verification_unavailable", 503);
  }
}
