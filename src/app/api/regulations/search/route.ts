import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { RegulationDatabase } from "@/lib/regulations/database.types";
import { loadE5Counter } from "@/lib/regulations/documents/chunk";
import { hybridSearch } from "@/lib/regulations/hybrid/engine";
import { searchInput } from "@/lib/regulations/hybrid/query";
import { openPinecone, vectorConfig } from "@/lib/regulations/vectors/pinecone";
import { queryPublishedVectors } from "@/lib/regulations/vectors/search";

export const maxDuration = 15;
const headers = { "Cache-Control": "no-store" };
const respond = (status: number, code: string) => Response.json({ error: { code } }, { status, headers });
const digest = (value: string) => createHash("sha256").update(value).digest();

async function boundedJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" || !request.body) {
    throw new Error("invalid_json");
  }
  const stream = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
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
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } finally { stream.releaseLock(); }
}

export async function POST(request: Request) {
  const key = process.env.REGULATION_SEARCH_ACCESS_KEY;
  const token = process.env.REGULATION_SEARCH_SUPABASE_JWT;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key || !token || !url || !anon) return respond(503, "regulation_search_not_configured");
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${key}`))) {
    return respond(401, "regulation_search_unauthorized");
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(11_000)]);
  const timedFetch: typeof fetch = (input, init) => fetch(input, {
    ...init, signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal,
  });
  const db = createClient<RegulationDatabase>(url, anon, {
    accessToken: async () => token, global: { fetch: timedFetch },
  });
  try {
    const admission = await db.rpc("admit_regulation_search");
    if (admission.error) return respond(503, "regulation_search_unavailable");
    if (!admission.data) return Response.json({ error: { code: "regulation_search_rate_limited" } },
      { status: 429, headers: { ...headers, "Retry-After": "60" } });

    let payload: unknown;
    try {
      payload = await Promise.race([boundedJson(request), new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(new Error("request_timeout")), { once: true }))]);
    } catch { return respond(signal.aborted ? 408 : 400, signal.aborted ? "regulation_search_timeout" : "invalid_search_body"); }
    const validated = searchInput.safeParse(payload);
    if (!validated.success) return respond(400, "invalid_search_parameters");

    const index = process.env.PINECONE_INDEX_NAME ?? "";
    const namespace = process.env.PINECONE_NAMESPACE ?? "";
    const pineconeKey = process.env.REGULATION_SEARCH_PINECONE_KEY;
    const tokenizer = process.env.REGULATION_E5_TOKENIZER;
    const freshness = Number(process.env.REGULATION_STATUS_FRESHNESS_DAYS ?? 30);
    const data = await hybridSearch(validated.data, db, {
      index, namespace, freshnessDays: Number.isInteger(freshness) && freshness >= 1 && freshness <= 365 ? freshness : 30,
      semantic: pineconeKey && tokenizer ? async (query, topK) => {
        const config = vectorConfig({ ...process.env, PINECONE_API_KEY: pineconeKey });
        const semanticSignal = AbortSignal.any([signal, AbortSignal.timeout(4_000)]);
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
    return Response.json(data, { headers });
  } catch {
    return respond(signal.aborted ? 504 : 503, signal.aborted ? "regulation_search_timeout" : "regulation_search_unavailable");
  }
}
