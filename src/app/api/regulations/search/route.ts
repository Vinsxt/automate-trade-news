import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { searchInput } from "@/lib/regulations/hybrid/query";
import { boundedJson, regulationSearchRuntime } from "@/lib/regulations/hybrid/runtime";

export const maxDuration = 15;
const headers = { "Cache-Control": "no-store" };
const respond = (status: number, code: string) => Response.json({ error: { code } }, { status, headers });

export async function POST(request: NextRequest) {
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(11_000)]);
  const runtime = regulationSearchRuntime(request, signal);
  if (runtime.denied === 401) return respond(401, "invalid_guest_session");
  if (runtime.denied !== null) return respond(runtime.denied, runtime.denied === 403 ? "regulation_search_cross_origin" : "regulation_search_not_configured");
  if (runtime.cookie) (await cookies()).set(runtime.cookie);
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
