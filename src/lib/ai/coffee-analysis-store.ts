import { createHash } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "../supabase/admin";
import type { CoffeeAnalysisStore } from "./coffee-analysis";

const responseSchema = z.object({
  ids: z.array(z.string().min(1)).length(3),
  sections: z.array(z.string().min(1)).length(3),
});
const rowSchema = z.object({ response: responseSchema, generated_at: z.iso.datetime({ offset: true }), bps_coverage: z.string() });
const selection = "response,generated_at,bps_coverage";

function readRow(data: unknown) {
  const row = rowSchema.parse(data);
  return { response: row.response, generatedAt: row.generated_at, coverage: row.bps_coverage };
}

export function coffeeCacheScope<T extends { key: string; promptVersion: string }>(evidence: T, local: boolean): T {
  if (!local) return evidence;
  return { ...evidence, key: createHash("sha256").update("local:" + evidence.key).digest("hex"),
    promptVersion: "local-" + evidence.promptVersion };
}

export function coffeeDailyCap(local = false) {
  const cap = Number(local ? process.env.COFFEE_AI_LOCAL_DAILY_CAP ?? 6 : process.env.COFFEE_AI_DAILY_CAP ?? 1);
  if (!Number.isInteger(cap) || cap < 1 || cap > 20) throw new Error("Invalid coffee analysis quota configuration");
  return cap;
}

export function coffeeAnalysisStore(dailyCap: number, local = false, db = createSupabaseAdminClient()): CoffeeAnalysisStore {
  return {
    async find(key) {
      const { data, error } = await db.from("ai_analyses").select(selection).eq("cache_key", key).not("bps_release_id", "is", null).maybeSingle();
      if (error) throw new Error("Analysis cache read failed");
      return data ? readRow(data) : null;
    },
    async previous(end, key) {
      const query = db.from("ai_analyses").select(selection)
        .eq("hs_code", "090111").eq("analysis_type", "coffee_outlook").not("bps_release_id", "is", null)
        .not("prompt_version", "like", "*bps-coffee-comparison-*");
      const scoped = local ? query.like("prompt_version", "local-*") : query.not("prompt_version", "like", "local-*");
      const { data, error } = await scoped
        .lte("period_end", end).neq("cache_key", key).order("period_end", { ascending: false })
        .order("generated_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error("Previous analysis read failed");
      return data ? readRow(data) : null;
    },
    async reserve({ snapshot, evidence, allowGenerate }) {
      const { data, error } = await db.rpc("reserve_bps_coffee_analysis", {
        release_id: snapshot, provider_model: evidence.model, generation: evidence.promptVersion,
        analysis_key: evidence.key, daily_cap: dailyCap, allow_generate: allowGenerate,
      });
      if (error) throw new Error("Analysis reservation failed");
      return z.union([
        z.object({ state: z.literal("reserved"), attemptId: z.uuid() }),
        z.object({ state: z.enum(["ready", "running", "unavailable"]) }),
      ]).parse(data);
    },
    async save(key, { snapshot, evidence }, response) {
      const { error } = await db.from("ai_analyses").upsert({
        cache_key: key, hs_code: "090111", analysis_type: "coffee_outlook",
        data_hash: evidence.dataHash, prompt_version: evidence.promptVersion, model: evidence.model,
        bps_release_id: snapshot, bps_coverage: evidence.period,
        period_start: evidence.start ?? evidence.end, period_end: evidence.end, response,
      }, { onConflict: "cache_key", ignoreDuplicates: true });
      if (error) throw new Error("Analysis cache write failed");
      const saved = await this.find(key);
      if (!saved) throw new Error("Analysis cache write was not visible");
      return saved;
    },
    async finish(attemptId, status) {
      const { error } = await db.from("trade_explanation_attempts").update({ status }).eq("id", attemptId);
      if (error) throw new Error("Analysis attempt update failed");
    },
  };
}
