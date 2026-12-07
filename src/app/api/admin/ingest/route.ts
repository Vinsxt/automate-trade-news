import { securityEvent } from "@/lib/ai/security-events";

export function POST() {
  securityEvent("admin_access_denied", { category: "operator_only" });
  return Response.json({ error: { code: "OPERATOR_ONLY", message: "Trade snapshots are prepared offline." } }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
