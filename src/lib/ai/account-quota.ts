import "server-only";

import { z } from "zod";
import { createPublicAiClient } from "../supabase/public-ai";

const time = z.iso.datetime({ offset: true });
const allowance = z.object({
  used: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  remaining: z.number().int().nonnegative(),
  resetAt: time,
});

export const accountQuotaSchema = z.object({
  plan: z.enum(["free", "pro"]),
  expiresAt: time.nullable(),
  daily: allowance,
  period: allowance,
});

export async function readAccountQuota(pool: "local" | "production", subject: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(3_000);
  const result = await createPublicAiClient(pool).rpc("read_account_ai_quota", {
    p_pool: pool, p_guest: subject,
  }).abortSignal(signal ? AbortSignal.any([signal, timeout]) : timeout);
  if (result.error) throw new Error("research_quota_unavailable");
  return accountQuotaSchema.parse(result.data);
}
