import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "node:crypto";
import type { RegulationDatabase } from "@/lib/regulations/database.types";
import { loadE5Counter } from "@/lib/regulations/documents/chunk";
import { hybridSearch } from "@/lib/regulations/hybrid/engine";
import type { SearchInput } from "@/lib/regulations/hybrid/query";
import { openPinecone, vectorConfig } from "@/lib/regulations/vectors/pinecone";
import { queryPublishedVectors } from "@/lib/regulations/vectors/search";

export async function boundedJson(request: Request, signal?: AbortSignal) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" || !request.body) {
    throw new Error("invalid_json");
  }
  const stream = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  const cancel = () => { void stream.cancel().catch(() => {}); };
  if (signal?.aborted) cancel();
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    for (;;) {
      const { value, done } = await stream.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        void stream.cancel();
        throw new Error("body_too_large");
      }
      parts.push(value);
    }
    signal?.throwIfAborted();
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } finally { signal?.removeEventListener("abort", cancel); stream.releaseLock(); }
}

export function regulationDevelopmentEnabled() {
  return process.env.NODE_ENV === "development" && process.env.REGULATION_SEARCH_DEVELOPMENT === "true";
}

export function regulationSearchAuthorized(request: Request, key: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${key}`));
}

export function regulationSearchRuntime(signal: AbortSignal, allowPrivateDevelopment = false, timings?: Record<string, number>) {
  const development = allowPrivateDevelopment && regulationDevelopmentEnabled();
  const index = process.env.PINECONE_INDEX_NAME ?? "";
  const namespace = process.env.PINECONE_NAMESPACE ?? "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = development ? process.env.SUPABASE_SERVICE_ROLE_KEY : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = development ? undefined : process.env.REGULATION_SEARCH_SUPABASE_JWT;
  if (!url || !key || (development ? namespace !== "indonesia-export-regulations-dev" : !token)) return null;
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
  const db = createClient<RegulationDatabase>(url, key, {
    ...(token && { accessToken: async () => token }),
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: timedFetch },
  });
  async function search(input: SearchInput) {
    const pineconeKey = process.env.REGULATION_SEARCH_PINECONE_KEY?.trim() || (development ? process.env.PINECONE_API_KEY : undefined);
    const tokenizer = process.env.REGULATION_E5_TOKENIZER;
    const freshness = Number(process.env.REGULATION_STATUS_FRESHNESS_DAYS ?? 30);
    return hybridSearch(input, db, {
      index, namespace, timings, freshnessDays: Number.isInteger(freshness) && freshness >= 1 && freshness <= 365 ? freshness : 30,
      semantic: pineconeKey && tokenizer ? async (query, topK) => {
        const config = vectorConfig({ ...process.env, PINECONE_API_KEY: pineconeKey });
        const semanticSignal = AbortSignal.any([signal, AbortSignal.timeout(development ? 8_000 : 4_000)]);
        const [provider, count] = await Promise.all([openPinecone(config, false, (input, init) => timedFetch(input, {
          ...init, signal: init?.signal ? AbortSignal.any([semanticSignal, init.signal]) : semanticSignal,
        })), loadE5Counter(tokenizer)]);
        const found = await queryPublishedVectors(query, config, provider, count, db, topK, async (usage) => {
          const result = await db.rpc("reserve_regulation_search_usage", {
            tokens: usage?.tokens ?? 0, searches: usage?.searches ?? 0,
            billed_tokens: usage?.actual ?? 0, billed_reads: usage?.reads ?? 0,
          });
          if (result.error || !result.data) throw new Error("semantic_budget_unavailable");
        });
        if (!found.queried) throw new Error("no_vector_publications");
        return found.evidence.map((match) => ({ id: match.chunk.id, score: match.score }));
      } : undefined,
    });
  }
  return { db, search };
}
