import "server-only";

import { publicRequestContext, recordProviderFailure, type PublicProviderBudget } from "@/lib/ai/public-limits";
import type { NextRequest } from "next/server";
import { localGuestSession } from "@/lib/auth/guest-session";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { RegulationDatabase } from "@/lib/regulations/database.types";
import { loadE5Counter } from "@/lib/regulations/documents/chunk";
import { hybridSearch } from "@/lib/regulations/hybrid/engine";
import type { SearchInput } from "@/lib/regulations/hybrid/query";
import { developmentNamespace, openPinecone, productionNamespace, vectorConfig } from "@/lib/regulations/vectors/pinecone";
import { queryPublishedVectors } from "@/lib/regulations/vectors/search";
import { createProductionRegulationClient } from "@/lib/supabase/public-ai";

export function regulationSearchRuntime(request: NextRequest, signal: AbortSignal, timings?: Record<string, number>) {
  const started = performance.now();
  const production = process.env.NODE_ENV === "production";
  const session = production ? publicRequestContext(request) : localGuestSession(request);
  if (timings) timings.guest_verify = performance.now() - started;
  if (session.denied !== null) return session;
  const index = process.env.PINECONE_INDEX_NAME ?? "";
  const namespace = production ? productionNamespace : process.env.PINECONE_NAMESPACE ?? "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (production ? !index : !url || !key || namespace !== developmentNamespace) return { denied: 503 as const };
  const timedFetch: typeof fetch = async (input, init) => {
    const started = performance.now();
    try {
      return await fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal });
    } finally {
      if (timings) {
        const target = new URL(typeof input === "string" ? input : input instanceof URL ? input : input.url);
        const stage = target.hostname.endsWith(".pinecone.io")
          ? target.pathname === "/embed" ? "embedding" : target.pathname === "/query" ? "pinecone" : null
          : target.pathname.startsWith("/rest/v1/") ? "postgres" : null;
        if (stage) timings[stage] = (timings[stage] ?? 0) + performance.now() - started;
      }
    }
  };
  let db: SupabaseClient<RegulationDatabase>;
  try {
    if (production) {
      db = createProductionRegulationClient(timedFetch);
    } else {
      if (!url || !key || !namespace) return { denied: 503 as const };
      db = createClient<RegulationDatabase>(url, key, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { fetch: timedFetch },
      });
    }
  } catch { return { denied: 503 as const }; }
  async function search(input: SearchInput, budget: PublicProviderBudget) {
    const pineconeKey = production ? process.env.REGULATION_PRODUCTION_PINECONE_KEY?.trim()
      : process.env.REGULATION_SEARCH_PINECONE_KEY?.trim() || process.env.PINECONE_API_KEY;
    const tokenizer = process.env.REGULATION_E5_TOKENIZER;
    const freshness = Number(process.env.REGULATION_STATUS_FRESHNESS_DAYS ?? 30);
    return hybridSearch(input, db, {
      index, namespace, timings, freshnessDays: Number.isInteger(freshness) && freshness >= 1 && freshness <= 365 ? freshness : 30,
      semantic: pineconeKey && tokenizer ? async (query, topK) => {
        const timeout = AbortSignal.timeout(8_000);
        const semanticSignal = AbortSignal.any([signal, timeout]);
        const stageStarted = performance.now();
        try {
          const config = vectorConfig({ ...process.env, PINECONE_API_KEY: pineconeKey, PINECONE_NAMESPACE: namespace });
          const [provider, count] = await Promise.all([openPinecone(config, false, (input, init) => timedFetch(input, {
            ...init, signal: init?.signal ? AbortSignal.any([semanticSignal, init.signal]) : semanticSignal,
          })), loadE5Counter(tokenizer)]);
          let embedding: Awaited<ReturnType<PublicProviderBudget["reserve"]>> | undefined;
          let querying: Awaited<ReturnType<PublicProviderBudget["reserve"]>> | undefined;
          const found = await queryPublishedVectors(query, config, provider, count, db, topK, async (usage) => {
            if (embedding && usage?.actual !== undefined) await budget.record(embedding, { embedding_calls: 1, embedding_tokens: usage.actual });
            if (querying && usage?.reads !== undefined) await budget.record(querying, { pinecone_queries: 1, pinecone_reads: usage.reads });
            if (!production) {
              const result = await db.rpc("reserve_regulation_search_usage", {
                tokens: usage?.tokens ?? 0, searches: usage?.searches ?? 0,
                billed_tokens: usage?.actual ?? 0, billed_reads: usage?.reads ?? 0,
              });
              if (result.error || !result.data) throw new Error("semantic_budget_unavailable");
            }
            if (usage?.tokens || usage?.searches) semanticSignal.throwIfAborted();
            if (usage?.tokens) embedding = await budget.reserve({ embedding_calls: 1, embedding_tokens: usage.tokens });
            if (usage?.searches) querying = await budget.reserve({ pinecone_queries: 1, pinecone_reads: budget.readEstimate() });
          });
          if (!found.queried) throw new Error("no_vector_publications");
          return found.evidence.map((match) => ({ id: match.chunk.id, score: match.score }));
        } catch (error) {
          if (!signal.aborted && !budget.blocked && !(error instanceof Error && error.message === "no_vector_publications")) {
            await recordProviderFailure(budget.db, budget.pool, "pinecone", timeout.aborted ? "timeout" : "upstream_error");
          }
          throw error;
        } finally {
          if (timings) timings.semantic_total = performance.now() - stageStarted;
        }
      } : undefined,
    });
  }
  const localSession = !("pool" in session) ? session : undefined;
  return { denied: null, localSession, db, search, cacheScope: [index, namespace] };
}
