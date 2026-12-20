import assert from "node:assert/strict";
import test from "node:test";
import type { GoogleGenAI } from "@google/genai";
import { generateWithBudget } from "./public-gemini";
import { PublicProviderBudget } from "./public-limits";

test("a Gemini deadline is counted without logging user content or upstream errors", async (t) => {
  const messages: string[] = [];
  t.mock.method(console, "info", (message: string) => messages.push(message));
  const results: { name: string; args: Record<string, unknown> }[] = [];
  const db = {
    rpc: (name: string, args: Record<string, unknown>) => ({
      abortSignal: async () => {
        results.push({ name, args });
        return { error: null, data: name === "reserve_account_ai_provider"
          ? { reason: null, reset_at: "2099-12-12T00:00:00+00:00" } : null };
      },
    }),
  } as unknown as ConstructorParameters<typeof PublicProviderBudget>[0];
  const deadline = new AbortController();
  const ai = {
    models: {
      async generateContent({ config }: { config: { abortSignal: AbortSignal } }) {
        const cancelled = new Promise<never>((_, reject) =>
          config.abortSignal.addEventListener("abort", () => reject(new Error("private upstream body")), { once: true }));
        deadline.abort();
        return cancelled;
      },
    },
  } as unknown as GoogleGenAI;
  const budget = new PublicProviderBudget(db, new AbortController().signal, "production");
  await assert.rejects(generateWithBudget(ai, {
    model: "fixture", contents: "private visitor question", config: { abortSignal: deadline.signal },
  }, budget), /private upstream body/);
  assert.deepEqual(results.map(({ name }) => name), ["reserve_account_ai_provider", "record_public_ai_event"]);
  assert.deepEqual(results[1].args, { p_pool: "production", p_event: "failed_gemini" });
  assert.match(messages[1], /"event":"provider_failure".*"provider":"gemini".*"category":"timeout"/);
  assert.doesNotMatch(messages.join(" "), /private visitor question|private upstream body/);
});
