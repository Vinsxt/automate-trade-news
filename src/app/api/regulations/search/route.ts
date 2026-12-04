import { createHash, timingSafeEqual } from "node:crypto";
import { searchInput } from "@/lib/regulations/hybrid/query";
import { boundedJson, regulationSearchRuntime } from "@/lib/regulations/hybrid/runtime";

export const maxDuration = 15;
const headers = { "Cache-Control": "no-store" };
const respond = (status: number, code: string) => Response.json({ error: { code } }, { status, headers });
const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request) {
  const key = process.env.REGULATION_SEARCH_ACCESS_KEY;
  if (!key) return respond(503, "regulation_search_not_configured");
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${key}`))) {
    return respond(401, "regulation_search_unauthorized");
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(11_000)]);
  const runtime = regulationSearchRuntime(signal, true);
  if (!runtime) return respond(503, "regulation_search_not_configured");
  try {
    const admission = await runtime.db.rpc("admit_regulation_search");
    if (admission.error) return respond(503, "regulation_search_unavailable");
    if (!admission.data) return Response.json({ error: { code: "regulation_search_rate_limited" } },
      { status: 429, headers: { ...headers, "Retry-After": "60" } });

    let payload: unknown;
    try {
      payload = await boundedJson(request, signal);
    } catch { return respond(signal.aborted ? 408 : 400, signal.aborted ? "regulation_search_timeout" : "invalid_search_body"); }
    const validated = searchInput.safeParse(payload);
    if (!validated.success) return respond(400, "invalid_search_parameters");

    return Response.json(await runtime.search(validated.data), { headers });
  } catch {
    return respond(signal.aborted ? 504 : 503, signal.aborted ? "regulation_search_timeout" : "regulation_search_unavailable");
  }
}
