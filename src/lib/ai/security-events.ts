import "server-only";

type Pool = "local" | "production";
type Provider = "gemini" | "pinecone" | "turnstile";
type Detail = { pool?: Pool; category?: string; provider?: Provider; usage?: Record<string, number> };
type Event = "guest_session_created" | "invalid_session" | "verification_failed" | "research_admitted"
  | "rate_limit_rejected" | "global_budget_rejected" | "concurrency_rejected" | "provider_failure"
  | "provider_usage" | "admin_access_denied" | "kill_switch_active" | "quota_store_failure";

export function securityEvent(event: Event, detail?: Detail) {
  console.info(JSON.stringify({ event, at: new Date().toISOString(), ...detail }));
}
