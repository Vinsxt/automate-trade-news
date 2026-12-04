import { digest } from "@/lib/regulations/documents/chunk";
import { answerFromEvidence, buildEvidence, regulatoryPrompt, validateSelection } from "@/lib/regulations/answers/answer";
import { answerModel, selectRegulationEvidence } from "@/lib/regulations/answers/gemini";
import { searchInput } from "@/lib/regulations/hybrid/query";
import { boundedJson, regulationSearchRuntime } from "@/lib/regulations/hybrid/runtime";

export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };
const failure = (status: number, code: string, extra?: HeadersInit) =>
  Response.json({ error: { code } }, { status, headers: { ...headers, ...extra } });

function setting(value: string | undefined, fallback: number, min: number, max: number) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(request.url).origin)) {
    return failure(403, "regulation_ask_cross_origin");
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(22_000)]);
  const runtime = regulationSearchRuntime(signal);
  if (!runtime) return failure(503, "regulation_ask_not_configured");
  try {
    const admission = await runtime.db.rpc("admit_regulation_search");
    if (admission.error) return failure(503, "regulation_ask_unavailable");
    if (!admission.data) return failure(429, "regulation_ask_rate_limited", { "Retry-After": "60" });
    let payload: unknown;
    try { payload = await boundedJson(request, signal); }
    catch { return failure(signal.aborted ? 408 : 400, "invalid_regulation_ask_body"); }

    const parsed = searchInput.safeParse(payload);
    const maxQuery = setting(process.env.REGULATION_ANSWER_QUERY_CHARS, 360, 20, 480);
    if (!parsed.success || parsed.data.query.length > maxQuery) return failure(400, "invalid_regulation_ask_parameters");
    const search = await runtime.search(parsed.data);
    const evidence = buildEvidence(search,
      setting(process.env.REGULATION_ANSWER_CONTEXT_TOKENS, 6500, 1500, 12000) -
        Buffer.byteLength(regulatoryPrompt + search.query), setting(process.env.REGULATION_ANSWER_EVIDENCE_LIMIT, 6, 1, 10));
    const fallback = answerFromEvidence(search, evidence);
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (search.productCoverage || !evidence.length || fallback.evidenceStatus === "conflicting" || !apiKey || process.env.REGULATION_ANSWERS_ENABLED !== "true") {
      return Response.json(fallback, { headers });
    }

    try {
      const output = setting(process.env.REGULATION_ANSWER_OUTPUT_TOKENS, 600, 128, 1500);
      const key = digest(JSON.stringify([regulatoryPrompt, answerModel(), output, search.normalizedQuery, search.mode, search.asOf, evidence]));
      const cached = await runtime.db.rpc("read_regulation_answer", { key });
      if (!cached.error && cached.data) {
        try { return Response.json(answerFromEvidence(search, evidence, validateSelection(cached.data, evidence, search.query)), { headers }); }
        catch { /* Retry validation with fresh generation. */ }
      }
      const budget = await runtime.db.rpc("reserve_regulation_answer", {
        cap: setting(process.env.REGULATION_ANSWER_DAILY_CAP, 10, 1, 100),
      });
      if (budget.error || !budget.data) return Response.json(fallback, { headers });
      const result = await selectRegulationEvidence(apiKey, search.query, evidence, output,
        AbortSignal.any([signal, AbortSignal.timeout(7_000)]));
      let chosen;
      try { chosen = validateSelection(result.text, evidence, search.query); } catch { /* Return the source excerpts. */ }
      await runtime.db.rpc("finish_regulation_answer", {
        key, selected: chosen ? result.text : null, prompt_tokens: result.input, completion_tokens: result.output,
      });
      return Response.json(chosen ? answerFromEvidence(search, evidence, chosen) : fallback, { headers });
    } catch { return Response.json(fallback, { headers }); }
  } catch { return failure(signal.aborted ? 504 : 503, "regulation_ask_unavailable"); }
}
