export const requestLimits = {
  guest_day: [5, 200], ip_hour: [20, 200], guest_minute: [2, 10],
  global_day: [200, 300], guest_active: [1, 3], global_active: [5, 5],
} as const;
export const providerLimits = {
  gemini_calls: 10, gemini_input: 150_000, gemini_output: 20_000, embedding_calls: 200,
  embedding_tokens: 50_000, pinecone_queries: 200, pinecone_reads: 5_000,
};

export function setting(name: string, fallback: number) {
  const raw = process.env["PUBLIC_AI_" + name.toUpperCase()];
  const value = raw ? Number(raw) : fallback;
  if (!Number.isSafeInteger(value) || value < 1 || value > 10_000_000) throw new Error("invalid_public_ai_configuration");
  return value;
}

export function configuredProviderLimits() {
  return Object.fromEntries(Object.entries(providerLimits).map(([name, cap]) => [name, setting(name, cap)]));
}
