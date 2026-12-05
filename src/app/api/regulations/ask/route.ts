import { regulationAnswerSetting, researchRegulation } from "@/lib/regulations/answers/research";
import { searchInput } from "@/lib/regulations/hybrid/query";
import { boundedJson, regulationDevelopmentEnabled, regulationSearchAuthorized, regulationSearchRuntime } from "@/lib/regulations/hybrid/runtime";

export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };
const failure = (status: number, code: string, extra?: HeadersInit) =>
  Response.json({ error: { code } }, { status, headers: { ...headers, ...extra } });

export async function POST(request: Request) {
  const development = regulationDevelopmentEnabled();
  const origin = request.headers.get("origin");
  const requestUrl = new URL(request.url);
  const host = request.headers.get("host") ?? "";
  // Next dev can canonicalize a loopback request URL to localhost.
  const sameLoopbackOrigin = development && /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(host) &&
    origin === `${requestUrl.protocol}//${host}`;
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== requestUrl.origin && !sameLoopbackOrigin)) {
    return failure(403, "regulation_ask_cross_origin");
  }
  const accessKey = process.env.REGULATION_SEARCH_ACCESS_KEY;
  if (development && (!accessKey || !regulationSearchAuthorized(request, accessKey))) {
    return failure(401, "regulation_ask_unauthorized");
  }
  const started = performance.now();
  const timings: Record<string, number> = {};
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]);
  const runtime = regulationSearchRuntime(signal, development, development ? timings : undefined);
  if (!runtime) return failure(503, "regulation_ask_not_configured");
  try {
    const admission = await runtime.db.rpc("admit_regulation_search");
    if (admission.error) return failure(503, "regulation_ask_unavailable");
    if (!admission.data) return failure(429, "regulation_ask_rate_limited", { "Retry-After": "60" });
    let payload: unknown;
    try { payload = await boundedJson(request, signal); }
    catch { return failure(signal.aborted ? 408 : 400, "invalid_regulation_ask_body"); }

    const processing = performance.now();
    const parsed = searchInput.safeParse(payload);
    timings.query_processing = performance.now() - processing;
    const maxQuery = regulationAnswerSetting(process.env.REGULATION_ANSWER_QUERY_CHARS, 360, 20, 480);
    if (!parsed.success || parsed.data.query.length > maxQuery) return failure(400, "invalid_regulation_ask_parameters");
    const result = await researchRegulation(parsed.data, runtime, signal, timings);
    timings.total = performance.now() - started;
    const timingHeader = Object.entries(timings).map(([name, elapsed]) => `${name};dur=${elapsed.toFixed(1)}`).join(", ");
    return Response.json({ ...result.answer,
      canRetryGeneration: Boolean(result.generationFailure && result.generationFailure !== "budget_unavailable"),
      ...(development && { usage: result.usage, generationFailure: result.generationFailure }) }, {
      headers: { ...headers, ...(development && { "Server-Timing": timingHeader }) },
    });
  } catch { return failure(signal.aborted ? 504 : 503, "regulation_ask_unavailable"); }
}
