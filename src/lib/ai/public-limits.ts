import "server-only";

import { createHash, createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { guestSessionCookie, verifyGuestSession } from "../auth/guest-session";
import { accountRequest } from "../auth/account";
import { localDevelopmentAccess } from "../local-development";
import { createPublicAiClient } from "../supabase/public-ai";
import { allowsAiOrigin } from "../api/request";
import { turnstileConfiguration } from "../auth/turnstile";
import { configuredProviderLimits, type providerLimits, requestLimits, setting } from "./limits-config";
import { securityEvent } from "./security-events";
import { accountQuotaSchema } from "./account-quota";

let killSwitchLogged = false;
function enabledSetting() {
  const enabled = process.env.PUBLIC_AI_ENABLED;
  if (enabled === "false" && !killSwitchLogged) securityEvent("kill_switch_active");
  killSwitchLogged = enabled === "false";
  return enabled;
}

type Meter = Partial<Record<keyof typeof providerLimits, number>>;
type Reserve = { reset: string; estimated: Meter };
type Db = ReturnType<typeof createPublicAiClient>;
type Timings = Record<string, number>;

function recordDuration(timings: Timings | undefined, stage: string, started: number) {
  if (timings) timings[stage] = (timings[stage] ?? 0) + performance.now() - started;
}

export function networkAddress(value: string | null) {
  const input = value?.trim();
  if (!input || input.includes("%")) return null;
  const family = isIP(input);
  if (family === 4) return input;
  if (family !== 6) return null;
  const canonical = new URL("http://[" + input + "]").hostname.slice(1, -1);
  const mapped = /^::ffff:([\da-f]{1,4}):([\da-f]{1,4})$/.exec(canonical);
  if (mapped) {
    const hi = parseInt(mapped[1], 16);
    const lo = parseInt(mapped[2], 16);
    return [hi >> 8, hi & 255, lo >> 8, lo & 255].join(".");
  }
  const [left, right] = canonical.split("::");
  const start = left ? left.split(":") : [];
  const end = right ? right.split(":") : [];
  const groups = right === undefined ? start : [...start, ...Array<string>(8 - start.length - end.length).fill("0"), ...end];
  return groups.slice(0, 4).join(":") + "::/64";
}

export function publicRequestContext(request: Request, subject: string | null) {
  const local = localDevelopmentAccess(request) === null;
  const enabled = enabledSetting();
  if (enabled !== "true" && !(local && !enabled)) return { denied: 503 as const, code: "public_ai_disabled" };
  if (local) {
    if (!subject) return { denied: 401 as const, code: "sign_in_required" };
    return { denied: null, pool: "local" as const, subject, cookie: undefined,
      ip: createHash("sha256").update("trade-local-loopback").digest("hex") };
  }

  const cookieRequest = request instanceof NextRequest ? request : new NextRequest(request.url, { headers: request.headers });
  const production = productionGuestContext(cookieRequest, subject);
  if (production.denied !== null) return production;
  if (!production.session) return { denied: 401 as const, code: "verification_required" };
  const { config, session, ip } = production;
  return { denied: null, pool: "production" as const, subject: production.subject, ip,
    cookie: session.signedWithPrevious ? guestSessionCookie(session.guest, config.cookies) : undefined };
}

export function productionGuestContext(request: NextRequest, subject: string | null, allowMissingOrigin = false, trial = false) {
  if (enabledSetting() !== "true" || process.env.NODE_ENV !== "production" || process.env.VERCEL !== "1" || process.env.VERCEL_ENV !== "production" ||
      process.env.PUBLIC_AI_TRUST_VERCEL !== "true") return { denied: 503 as const, code: "public_ai_unavailable" };

  const config = turnstileConfiguration();
  if (!config) return { denied: 503 as const, code: "public_ai_unavailable" };
  if (!allowsAiOrigin(request, allowMissingOrigin)) return { denied: 403 as const, code: "public_ai_cross_origin" };

  // Only the platform-owned header is read, after explicit deployment opt-in.
  const ip = networkAddress(request.headers.get("x-vercel-forwarded-for"));
  const secret = process.env.PUBLIC_AI_IP_SECRET;
  if (!ip || !secret || !/^[0-9a-f]{64}$/i.test(secret) || secret.length !== 64) {
    return { denied: 503 as const, code: "public_ai_unavailable" };
  }
  if (!subject && !trial) return { denied: 401 as const, code: "sign_in_required" };
  const cookies = trial ? { ...config.cookies, name: "__Host-gti-trial" } : config.cookies;
  const value = request.cookies.get(cookies.name)?.value;
  const proof = value ? verifyGuestSession(value, cookies) : null;
  const session = trial || proof?.guest.guestId === subject ? proof : null;
  if (value !== undefined && !session) securityEvent("invalid_session", { pool: "production" });
  return { denied: null, config: { ...config, cookies }, session, subject: subject ?? "",
    ip: createHmac("sha256", Buffer.from(secret, "hex")).update(trial ? `prototype-regulation:${ip}` : ip).digest("hex") };
}

export const decisionSchema = z.object({
  reason: z.string().nullable(), reset_at: z.iso.datetime({ offset: true }).nullable(), quota: accountQuotaSchema.optional(),
});

class RateLimit extends Error {
  constructor(readonly reason: string, readonly reset: string | null) { super(reason); }
}

function denied(code: string, status: number, reset?: string | null) {
  const capacity = code.startsWith("global_") || code === "provider_capacity";
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (reset) headers["Retry-After"] = String(Math.max(1, Math.ceil((Date.parse(reset) - Date.now()) / 1000)));
  return NextResponse.json({
    error: { code, ...(reset && { resetAt: reset }) },
    message: code === "sign_in_required" ? "Sign in to use AI research." : status === 429
      ? capacity ? "AI research is at capacity. Try again after the reset." : "Your research limit was reached. Try again after the reset."
      : "AI research is temporarily unavailable.",
  }, { status, headers });
}

const rejectionCode = z.enum(["guest_day", "account_month", "account_period", "ip_hour", "guest_minute", "global_day", "global_concurrency", "guest_concurrency", "provider_capacity", "trial_provider_exhausted"]);
function logRejection(reason: string, pool: "local" | "production") {
  const category = rejectionCode.safeParse(reason).data;
  securityEvent(category?.endsWith("_concurrency") ? "concurrency_rejected"
    : category === "global_day" || category === "provider_capacity" || category === "trial_provider_exhausted" ? "global_budget_rejected" : "rate_limit_rejected",
  { pool, category });
}

export async function recordProviderFailure(db: Db, pool: "local" | "production",
  provider: "gemini" | "pinecone" | "turnstile", category: "timeout" | "upstream_error") {
  securityEvent("provider_failure", { pool, provider, category });
  try {
    const result = await db.rpc("record_public_ai_event", { p_pool: pool, p_event: `failed_${provider}` }).abortSignal(AbortSignal.timeout(750));
    if (result.error) securityEvent("quota_store_failure", { pool, category: "monitoring_write" });
  } catch {
    securityEvent("quota_store_failure", { pool, category: "monitoring_write" });
  }
}

export class PublicProviderBudget {
  blocked?: Error;
  noUsableResult = false;

  constructor(readonly db: Db, readonly signal: AbortSignal, readonly pool: "local" | "production",
    private readonly tier: "free" | "pro" = "free", private timings?: Timings, readonly trial = false) {}

  async reserve(estimated: Meter, optionalCapacity = false): Promise<Reserve> {
    if (this.blocked) throw this.blocked;
    const started = performance.now();
    try {
      this.signal.throwIfAborted();
      const limits = configuredProviderLimits();
      const percent = setting(`${this.tier}_provider_percent`, this.tier === "free" ? 70 : 100);
      const result = await this.db.rpc(this.trial ? "reserve_prototype_regulation_provider" : "reserve_account_ai_provider", {
        p_amounts: estimated, p_limits: limits, ...(!this.trial && { p_tier: this.tier, p_percent: percent }),
      }).abortSignal(AbortSignal.any([this.signal, AbortSignal.timeout(3_000)]));
      if (result.error) throw new Error("public_ai_meter_unavailable");
      const decision = decisionSchema.parse(result.data);
      if (decision.reason) throw new RateLimit(decision.reason, decision.reset_at);
      if (!decision.reset_at) throw new Error("public_ai_meter_unavailable");
      this.signal.throwIfAborted();
      securityEvent("provider_usage", { pool: this.pool, category: "reserved", usage: estimated });
      return { estimated, reset: decision.reset_at };
    } catch (error) {
      if (optionalCapacity && error instanceof RateLimit && (error.reason === "provider_capacity" ||
        this.trial && error.reason === "trial_provider_exhausted")) {
        logRejection(error.reason, this.pool);
        // Optional generation shares one capacity fallback in the research core.
        if (error.reason === "trial_provider_exhausted") throw new Error("provider_capacity");
        throw error;
      }
      this.blocked = error instanceof Error ? error : new Error("public_ai_meter_unavailable");
      throw this.blocked;
    } finally {
      recordDuration(this.timings, "provider_reserve", started);
    }
  }

  async record(reservation: Reserve, actual: Meter) {
    const started = performance.now();
    try {
      const result = await this.db.rpc(this.trial ? "record_prototype_regulation_provider" : "record_account_ai_provider", {
        p_reset: reservation.reset, p_reserved: reservation.estimated, p_actual: actual, ...(!this.trial && { p_tier: this.tier }),
      }).abortSignal(AbortSignal.timeout(2_000));
      if (result.error) throw new Error("public_ai_meter_unavailable");
      if (this.trial && Object.entries(actual).some(([key, amount]) => amount > (reservation.estimated[key as keyof Meter] ?? 0))) {
        this.blocked = new Error("trial_provider_estimate_exceeded");
      }
      securityEvent("provider_usage", { pool: this.pool, category: "reported", usage: actual });
    } catch {
      this.blocked = new Error("public_ai_meter_unavailable");
    } finally {
      recordDuration(this.timings, "provider_settle", started);
    }
  }

  readEstimate() { return this.trial ? 25 : setting("pinecone_read_estimate", 25); }
}

export async function withPublicAi(request: Request, run: (budget: PublicProviderBudget) => Promise<Response>,
  timings?: Timings, preflight?: Response) {
  const started = performance.now();
  const account = accountRequest(request);
  const context = publicRequestContext(request, await account.subject());
  if (context.denied !== null) return account.respond(denied(context.code, context.denied));
  if (preflight) return account.respond(preflight);
  const local = context.pool === "local";
  if (!local) timings = undefined;
  recordDuration(timings, "access_context", started);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(58_000)]);
  try {
    const db = createPublicAiClient(context.pool);
    const lease = randomUUID();
    const limits = Object.fromEntries(Object.entries(requestLimits)
      .map(([name, defaults]) => ["p_" + name, setting(local ? "local_" + name : name, defaults[local ? 1 : 0])]));
    const release = async () => {
      const releasing = performance.now();
      // An uncertain admission or a disconnected client can leave a committed lease.
      try {
        const result = await db.rpc("release_public_ai", { p_lease: lease }).abortSignal(AbortSignal.timeout(2_000));
        if (result.error) throw new Error("release_failed");
      } catch { securityEvent("quota_store_failure", { pool: context.pool, category: "release" }); }
      recordDuration(timings, "lease_release", releasing);
    };
    const restore = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const refund = await db.rpc("restore_account_ai", {
            p_pool: context.pool, p_lease: lease, p_guest: context.subject,
          }).abortSignal(AbortSignal.timeout(1_000));
          if (refund.error) throw new Error("account_restoration_unavailable");
          return refund.data === null ? null : accountQuotaSchema.parse(refund.data);
        } catch {
          if (attempt === 1) securityEvent("quota_store_failure", { pool: context.pool, category: "restoration" });
        }
      }
      return null;
    };
    let decision: z.infer<typeof decisionSchema>;
    try {
      const admitting = performance.now();
      const result = await db.rpc("admit_account_ai", {
        p_pool: context.pool, p_lease: lease, p_guest: context.subject, p_ip: context.ip, ...limits,
        p_guest_day: 5, // Retains the installed admission RPC signature.
      }).abortSignal(AbortSignal.any([signal, AbortSignal.timeout(3_000)]));
      recordDuration(timings, "admission", admitting);
      if (result.error) throw new Error("public_ai_admission_unavailable");
      decision = decisionSchema.parse(result.data);
    } catch (error) {
      await restore();
      await release();
      throw error;
    }
    let response: Response;
    let restored = false;
    if (decision.reason) {
      logRejection(decision.reason, context.pool);
      response = denied(decision.reason, 429, decision.reset_at);
    } else {
      try {
        if (!decision.quota) throw new Error("account_quota_unavailable");
        securityEvent("research_admitted", { pool: context.pool });
        const budget = new PublicProviderBudget(db, signal, context.pool, decision.quota.plan, timings);
        try {
          signal.throwIfAborted();
          response = await run(budget);
          if (budget.blocked) throw budget.blocked;
        } catch (error) {
          const failure = budget.blocked ?? error;
          if (failure instanceof RateLimit) logRejection(failure.reason, context.pool);
          else if (budget.blocked && !signal.aborted) securityEvent("quota_store_failure", { pool: context.pool, category: "provider_meter" });
          response = failure instanceof RateLimit ? denied(failure.reason, 429, failure.reset) : denied("public_ai_unavailable", 503);
        }
        // Restore account allowance only. IP, global and actual provider charges still apply.
        if (response.status >= 500 || response.status === 429 || budget.noUsableResult) {
          const quota = await restore();
          if (quota) {
            decision.quota = quota;
            restored = true;
          }
        }
      } finally {
        await release();
      }
    }
    if (decision.quota) {
      response.headers.set("X-Research-Remaining", String(decision.quota.daily.remaining));
      response.headers.set("X-Research-Reset", decision.quota.daily.resetAt);
    }
    if (restored) response.headers.set("X-Research-Restored", "true");
    if (timings) {
      recordDuration(timings, "gate_total", started);
      response.headers.set("Server-Timing", Object.entries(timings)
        .map(([stage, elapsed]) => `${stage};dur=${elapsed.toFixed(1)}`).join(", "));
    }
    if (!context.cookie) return account.respond(response);
    const withCookie = new NextResponse(response.body, response);
    withCookie.cookies.set(context.cookie);
    return account.respond(withCookie);
  } catch {
    securityEvent("quota_store_failure", { pool: context.pool, category: "admission" });
    return account.respond(denied("public_ai_unavailable", 503));
  }
}
