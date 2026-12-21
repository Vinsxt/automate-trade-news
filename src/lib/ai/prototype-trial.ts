import "server-only";

import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readApiJson } from "../api/request";
import { guestSessionCookie, newGuestSession } from "../auth/guest-session";
import { verifyTurnstile } from "../auth/turnstile";
import { merchantTrialEnabled } from "../merchant-prototype";
import { createPrototypeTrialClient } from "../supabase/public-ai";
import { EXPLANATION_MODEL } from "../trade/ranked-explanation";
import type { ResearchOutcome } from "../regulations/answers/outcome";
import { decisionSchema, productionGuestContext, PublicProviderBudget, recordProviderFailure } from "./public-limits";
import { securityEvent } from "./security-events";

const statusSchema = decisionSchema.extend({
  remaining: z.number().int().min(0).max(5),
  outcome: z.string().nullable(),
});
const verificationInput = z.object({ token: z.string().min(1).max(2048) }).strict();
const requestId = z.uuid({ version: "v4" });
type Db = ReturnType<typeof createPrototypeTrialClient>;

function context(request: NextRequest, allowMissingOrigin = false) {
  if (!merchantTrialEnabled() || process.env.PROTOTYPE_RAG_BUDGET_APPROVED !== "true" ||
    !process.env.REGULATION_PRODUCTION_PINECONE_KEY?.trim() || !process.env.REGULATION_E5_TOKENIZER?.trim() ||
    process.env.PINECONE_PLAN !== "starter" || !process.env.PINECONE_INDEX_NAME?.trim() ||
    !process.env.REGULATION_SEARCH_SUPABASE_JWT?.trim() ||
    (process.env.REGULATION_ANSWERS_ENABLED === "true" && process.env.GEMINI_API_KEY?.trim() &&
      process.env.TRADE_EXPLANATION_MODEL && process.env.TRADE_EXPLANATION_MODEL !== EXPLANATION_MODEL)) {
    return { denied: 503 as const, code: "trial_unavailable" };
  }
  return productionGuestContext(request, null, allowMissingOrigin, true);
}

function fail(status: number, code: string, resetAt?: string | null, remaining?: number) {
  const headers: Record<string, string> = { "Cache-Control": "private, no-store" };
  if (remaining !== undefined) headers["X-Trial-Remaining"] = String(remaining);
  if (resetAt) headers["Retry-After"] = String(Math.max(1, Math.ceil((Date.parse(resetAt) - Date.now()) / 1000)));
  return NextResponse.json({ error: { code, ...(resetAt && { resetAt }) } }, { status, headers });
}

async function credit(db: Db, action: "status" | "admit" | "settle", ip: string, guest: string,
  id: string | null, signal?: AbortSignal, outcome?: ResearchOutcome) {
  const timeout = AbortSignal.timeout(2_000);
  const result = await db.rpc("prototype_regulation_credit", {
    p_action: action, p_id: id, p_ip: ip, p_guest: guest, ...(outcome && { p_outcome: outcome }),
  }).abortSignal(signal ? AbortSignal.any([signal, timeout]) : timeout);
  if (result.error) throw new Error("trial_credit_unavailable");
  return statusSchema.parse(result.data);
}

export async function prototypeTrialSession(request: NextRequest) {
  try {
    const read = request.method === "GET";
    const access = context(request, read);
    if (access.denied !== null) return fail(access.denied, access.code);
    if (request.nextUrl.search) return fail(400, "invalid_verification_request");
    const db = createPrototypeTrialClient();
    const existing = access.session;
    const ready = async (guest: ReturnType<typeof newGuestSession>, setCookie: boolean) => {
      const quota = await credit(db, "status", access.ip, guest.guestId, null, request.signal);
      const response = NextResponse.json({ state: "ready", trialRemaining: quota.remaining }, {
        headers: { "Cache-Control": "private, no-store" },
      });
      if (setCookie) response.cookies.set(guestSessionCookie(guest, access.config.cookies));
      return response;
    };
    if (read) {
      if (existing) return await ready(existing.guest, existing.signedWithPrevious);
      return NextResponse.json({ state: "verification_required", siteKey: access.config.siteKey }, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    const body = await readApiJson(request);
    if (body.status) return fail(body.status, "invalid_verification_request");
    const input = verificationInput.safeParse(body.body);
    if (!input.success) return fail(400, "invalid_verification_request");
    if (existing) return await ready(existing.guest, existing.signedWithPrevious);

    const { token } = input.data;
    const reserved = await db.rpc("reserve_guest_verification", {
      p_ip: access.ip, p_token: createHash("sha256").update(token).digest("hex"),
    }).abortSignal(AbortSignal.any([request.signal, AbortSignal.timeout(2_000)]));
    if (reserved.error) throw new Error("trial_verification_unavailable");
    const decision = decisionSchema.parse(reserved.data);
    if (decision.reason) return fail(decision.reason === "verification_replayed" ? 409 : 429, decision.reason, decision.reset_at);
    const proof = await verifyTurnstile(token, access.config, request.signal);
    if (proof !== "verified") {
      securityEvent("verification_failed", { pool: "production", category: proof });
      if (proof !== "invalid") await recordProviderFailure(db, "production", "turnstile", proof === "timeout" ? "timeout" : "upstream_error");
      return fail(proof === "invalid" ? 403 : proof === "timeout" ? 504 : 503, "verification_failed");
    }
    const response = await ready(newGuestSession(), true);
    securityEvent("guest_session_created", { pool: "production", category: "prototype_trial" });
    return response;
  } catch {
    return fail(503, "trial_unavailable");
  }
}

export async function withPrototypeTrial(request: NextRequest, signal: AbortSignal,
  run: (budget: PublicProviderBudget) => Promise<{ response: Response; outcome: ResearchOutcome }>, preflight?: Response) {
  const access = context(request);
  if (access.denied !== null) return fail(access.denied, access.code);
  if (!access.session) return fail(401, "verification_required");
  if (preflight) return preflight;
  const id = requestId.safeParse(request.headers.get("x-research-request-id"));
  if (!id.success) return fail(400, "invalid_regulation_ask_parameters");
  const session = access.session;
  try {
    const db = createPrototypeTrialClient();
    const admit = await credit(db, "admit", access.ip, session.guest.guestId, id.data, signal);
    if (admit.reason === "trial_provider_halted") return fail(503, "trial_unavailable");
    if (admit.reason) return fail(admit.reason === "trial_duplicate" ? 409 : 429, admit.reason, admit.reset_at, admit.remaining);

    let response: Response;
    let outcome: ResearchOutcome;
    const budget = new PublicProviderBudget(db, signal, "production", "free", undefined, true);
    try {
      signal.throwIfAborted();
      ({ response, outcome } = await run(budget));
      signal.throwIfAborted();
      if (budget.blocked) throw budget.blocked;
    } catch (error) {
      outcome = "provider_failure";
      const code = error instanceof Error ? error.message : "";
      response = code === "trial_provider_exhausted" || code === "provider_capacity"
        ? fail(429, code) : fail(signal.aborted ? 504 : 503, "trial_unavailable");
    }
    // A lost acknowledgement may follow a committed settlement. Retry the same
    // transition without using the client abort signal and return only verified balances.
    const settle = () => credit(db, "settle", access.ip, session.guest.guestId, id.data, undefined, outcome);
    const result = await settle().catch(settle);
    if (result.outcome !== outcome) return fail(503, "trial_settlement_unavailable");
    response.headers.set("X-Trial-Remaining", String(result.remaining));
    response.headers.set("X-Research-Outcome", outcome);
    if (!session.signedWithPrevious) return response;
    const renewed = new NextResponse(response.body, response);
    renewed.cookies.set(guestSessionCookie(session.guest, access.config.cookies));
    return renewed;
  } catch {
    return fail(503, "trial_settlement_unavailable");
  }
}
