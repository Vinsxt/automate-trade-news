export async function readQuotaNotice(response: Response) {
  if (response.status !== 429) return null;
  const data = await response.json().catch(() => null);
  const code = data?.error?.code;
  const reset = Date.parse(data?.error?.resetAt ?? "");
  const seconds = Number(response.headers.get("Retry-After")) || 60;
  const retryAt = Number.isFinite(reset) ? reset : Date.now() + seconds * 1_000;
  const time = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(retryAt);
  const capacity = typeof code === "string" && (code.startsWith("global_") || code === "provider_capacity");
  return { retryAt, message: `${capacity ? "AI research is at capacity." : code === "account_month" ? "Your monthly research limit was reached." : "Your research limit was reached."} Try again after ${time}.` };
}
