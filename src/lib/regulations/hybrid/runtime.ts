import "server-only";

import { recordProviderFailure, type PublicProviderBudget } from "@/lib/ai/public-limits";
import { configuredProviderLimits, setting } from "@/lib/ai/limits-config";
import type { NextRequest } from "next/server";
import { localDevelopmentAccess } from "@/lib/local-development";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { RegulationDatabase } from "@/lib/regulations/database.types";
import { loadE5Counter } from "@/lib/regulations/documents/chunk";
import { hybridSearch } from "@/lib/regulations/hybrid/engine";
import type { SearchInput } from "@/lib/regulations/hybrid/query";
import { developmentNamespace, indexingVersion, openPinecone, productionNamespace, vectorConfig, VectorFailure } from "@/lib/regulations/vectors/pinecone";
import { queryPublishedVectors } from "@/lib/regulations/vectors/search";
import { createProductionRegulationClient } from "@/lib/supabase/public-ai";

export function regulationSearchRuntime(request: NextRequest, signal: AbortSignal, timings?: Record<string, number>) {
  const production = process.env.NODE_ENV === "production";
  const localDenial = localDevelopmentAccess(request);
  if (!production && localDenial !== null) return { denied: localDenial };
  const index = process.env.PINECONE_INDEX_NAME ?? "";
  const namespace = production ? productionNamespace : process.env.PINECONE_NAMESPACE ?? "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const pineconeKey = production ? process.env.REGULATION_PRODUCTION_PINECONE_KEY?.trim()
    : process.env.REGULATION_SEARCH_PINECONE_KEY?.trim() || process.env.PINECONE_API_KEY;
  const tokenizer = process.env.REGULATION_E5_TOKENIZER?.trim();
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
  let productionVectors: ReturnType<typeof vectorConfig> | undefined;
  try {
    if (production) {
      if (!pineconeKey || !tokenizer) return { denied: 503 as const };
      productionVectors = vectorConfig({ ...process.env, PINECONE_API_KEY: pineconeKey, PINECONE_NAMESPACE: namespace });
      configuredProviderLimits();
      setting("pinecone_read_estimate", 25);
      db = createProductionRegulationClient(timedFetch);
    } else {
      if (!url || !key || !namespace) return { denied: 503 as const };
      db = createClient<RegulationDatabase>(url, key, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { fetch: timedFetch },
      });
    }
  } catch { return { denied: 503 as const }; }
  let checkedPublication: Promise<Awaited<ReturnType<typeof loadE5Counter>> | undefined> | undefined;
  async function checkPublication() {
    if (productionVectors) {
      const published = await db.from("regulation_vector_publications").select("document_id")
        .eq("namespace", productionVectors.namespace).eq("embedding_model", productionVectors.model)
        .eq("indexing_version", indexingVersion).like("index_key", `${productionVectors.index}@%`).limit(1)
        .abortSignal(AbortSignal.timeout(3_000));
      if (published.error || !published.data?.length) throw new Error("production_publication_unavailable");
      if (!tokenizer) throw new Error("production_tokenizer_unavailable");
      return loadE5Counter(tokenizer);
    }
  }
  const ensureProductionPublication = () => checkedPublication ??= checkPublication();
  async function search(input: SearchInput, budget: PublicProviderBudget, controls?: Pick<Parameters<typeof hybridSearch>[2],
    "hints" | "contextualDocuments" | "clarify" | "contextFocus">) {
    const productionCount = await ensureProductionPublication();
    const freshness = Number(process.env.REGULATION_STATUS_FRESHNESS_DAYS ?? 30);
    let productionUnavailable = false;
    const result = await hybridSearch(input, db, {
      ...controls, index, namespace, timings, freshnessDays: Number.isInteger(freshness) && freshness >= 1 && freshness <= 365 ? freshness : 30,
      semantic: pineconeKey && tokenizer ? async (query, topK) => {
        const timeout = AbortSignal.timeout(8_000);
        const semanticSignal = AbortSignal.any([signal, timeout]);
        const stageStarted = performance.now();
        try {
          const config = productionVectors ?? vectorConfig({ ...process.env, PINECONE_API_KEY: pineconeKey, PINECONE_NAMESPACE: namespace });
          const [provider, count] = await Promise.all([openPinecone(config, false, (input, init) => timedFetch(input, {
            ...init, signal: init?.signal ? AbortSignal.any([semanticSignal, init.signal]) : semanticSignal,
          })), productionCount ?? loadE5Counter(tokenizer)]);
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
            if (usage?.tokens) embedding = await budget.reserve({ embedding_calls: 1, embedding_tokens: budget.trial ? 512 : usage.tokens });
            if (usage?.searches) querying = await budget.reserve({ pinecone_queries: 1, pinecone_reads: budget.readEstimate() });
          });
          if (!found.queried) {
            productionUnavailable = production;
            throw new Error("no_vector_publications");
          }
          return found.evidence.map((match) => ({ id: match.chunk.id, score: match.score }));
        } catch (error) {
          if (production && error instanceof VectorFailure && error.code === "pinecone_authentication_failed") {
            productionUnavailable = true;
          }
          if (!signal.aborted && !budget.blocked && !(error instanceof Error && error.message === "no_vector_publications")) {
            await recordProviderFailure(budget.db, budget.pool, "pinecone", timeout.aborted ? "timeout" : "upstream_error");
          }
          throw error;
        } finally {
          if (timings) timings.semantic_total = performance.now() - stageStarted;
        }
      } : undefined,
    });
    if (productionUnavailable) throw new Error("production_vectors_unavailable");
    return result;
  }
  return { denied: null, db, search, ensureProductionPublication, cacheScope: [index, namespace] };
}
