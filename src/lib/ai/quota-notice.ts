import { formatJakartaTime } from "./jakarta-time";

export async function readQuotaNotice(response: Response) {
  if (response.status !== 429) return null;
  const data = await response.json().catch(() => null);
  const code = data?.error?.code;
  const reset = Date.parse(data?.error?.resetAt ?? "");
  const seconds = Number(response.headers.get("Retry-After")) || 60;
  const retryAt = Number.isFinite(reset) ? reset : Date.now() + seconds * 1_000;
  const time = formatJakartaTime(retryAt);
  const capacity = typeof code === "string" && (code.startsWith("global_") || code === "provider_capacity");
  const exceeded = code === "account_month" ? "Your monthly research limit was reached."
    : code === "account_period" ? "Your research limit for this billing period was reached."
      : "Your research limit was reached.";
  return { retryAt, message: `${capacity ? "AI research is at capacity." : exceeded} Try again after ${time}.` };
}
