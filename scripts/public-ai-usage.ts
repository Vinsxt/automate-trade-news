import { parseArgs } from "node:util";
import { providerLimits, requestLimits, setting } from "../src/lib/ai/limits-config";
import { createSupabaseAdminClient } from "../src/lib/supabase/admin";

async function main() {
  const { values } = parseArgs({ options: { cleanup: { type: "boolean" }, "keep-days": { type: "string", default: "7" } } });
  const keepDays = Number(values["keep-days"]);
  if (!/^[0-7]$/.test(values["keep-days"]!) || (!values.cleanup && keepDays !== 7)) throw new Error("invalid_retention");
  const db = createSupabaseAdminClient();
  const pools = ["local", "production"] as const;
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const signal = AbortSignal.timeout(10_000);

  let pruned = 0;
  if (values.cleanup) {
    for (const pool of [...pools, "provider", "operations", "verification"]) {
      const result = await db.rpc("prune_public_ai", { p_pool: pool, p_keep_days: keepDays }).abortSignal(signal);
      if (result.error || typeof result.data !== "number") throw new Error("cleanup_failed");
      pruned += result.data;
    }
  }

  const [counters, ...leases] = await Promise.all([
    db.from("public_ai_counters").select("pool,scope,subject,used,observed")
      .eq("window_start", dayStart.toISOString()).or("scope.eq.global_day,pool.in.(provider,operations)").limit(100).abortSignal(signal),
    ...pools.map((pool) => db.from("public_ai_leases").select("id", { count: "exact", head: true })
      .eq("pool", pool).gt("expires_at", new Date().toISOString()).abortSignal(signal)),
  ]);
  if (counters.error || !counters.data || counters.data.length === 100 || leases.some((result) => result.error)) {
    throw new Error("usage_unavailable");
  }
  const rows = counters.data;
  const daily = Object.fromEntries(pools.map((pool, i) => {
    const used = Number(rows.find((row) => row.pool === pool && row.scope === "global_day")?.used ?? 0);
    return [pool, { admitted: used, activeLeases: leases[i].count,
      globalRemaining: Math.max(0, setting(pool === "local" ? "local_global_day" : "global_day", requestLimits.global_day[i]) - used) }];
  }));
  const provider = Object.fromEntries(Object.entries(providerLimits).map(([scope, cap]) => {
    const row = rows.find((record) => record.pool === "provider" && record.subject === "all" && record.scope === scope);
    const accounted = Number(row?.used ?? 0);
    return [scope, { accounted, reported: Number(row?.observed ?? 0), remaining: Math.max(0, setting(scope, cap) - accounted) }];
  }));
  const totals = (prefix: string) => Object.fromEntries(rows.filter((row) => row.pool === "operations" && row.scope.startsWith(prefix))
    .map((row) => [`${row.subject}:${row.scope.slice(prefix.length)}`, Number(row.used)]));
  const blockedByReason = totals("blocked_");
  const failuresByProvider = totals("failed_");
  console.log(JSON.stringify({
    day: dayStart.toISOString().slice(0, 10), daily, provider,
    blocked: Object.values(blockedByReason).reduce((sum, n) => sum + n, 0), blockedByReason,
    providerFailures: Object.values(failuresByProvider).reduce((sum, n) => sum + n, 0), failuresByProvider,
    ...(values.cleanup && { pruned }),
  }, null, 2));
}

main().catch(() => {
  console.error("Public AI usage unavailable. Check the operator database credentials, migration, and arguments.");
  process.exitCode = 1;
});
