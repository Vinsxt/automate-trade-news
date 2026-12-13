import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { PublicProviderBudget } from "../../ai/public-limits";
import { askInput } from "../hybrid/query";
import { researchRegulation } from "./research";
import { researchTrialOutcome } from "./trial-outcome";

type Runtime = Parameters<typeof researchRegulation>[1];
type Search = Awaited<ReturnType<Runtime["search"]>>;
const signal = new AbortController().signal;
const reset_at = "2099-01-01T00:00:00+00:00";
const officialUrl = "https://peraturan.go.id/id/permenkeu-no-155-pmk-04-2022-tahun-2022";
const source = {
  title: "Ketentuan Kepabeanan di Bidang Ekspor", identifier: "PMK 155/PMK.04/2022 Tahun 2022",
  binding: true, usableForCurrentLaw: true, sourceUrls: [officialUrl], applicability: "general_export",
  warnings: [], amendments: [], hsCodes: [], context: [], legalStatus: "ACTIVE",
} as unknown as Search["evidence"][number];
const peb = { ...source, article: "2", pageStart: 5, pageEnd: 5,
  text: "Barang yang akan diekspor wajib diberitahukan ke Kantor Pabean dengan menggunakan Pemberitahuan Pabean Ekspor." };
const documents = { ...source, article: "12", pageStart: 10, pageEnd: 10,
  text: "kelengkapan pengisian data Pemberitahuan Pabean Ekspor dan dokumen pelengkap pabean. invoice; packing list; bill of lading/airway bill; dokumen pelengkap lainnya" };
const reference = "Which documents does PMK 155/PMK.04/2022 list in Article 12?";

function fixture(t: TestContext) {
  const old = process.env;
  process.env = { ...old, REGULATION_ANSWERS_ENABLED: "true", GEMINI_API_KEY: "fixture" };
  t.after(() => { process.env = old; });
  const calls = { gemini: 0, input: 0, output: 0, geminiReservations: 0, embedding: 0, pinecone: 0, reads: 0 };
  let scenario = "available";
  const db = {
    rpc(name: string, { p_amounts: amounts = {}, p_actual: actual = {} } = {}) {
      return { abortSignal: async () => {
        if (name === "record_prototype_regulation_provider") {
          if (scenario === "settlement" && "gemini_calls" in actual) return { error: true };
          calls.input += Number("gemini_input" in actual ? actual.gemini_input : 0);
          calls.output += Number("gemini_output" in actual ? actual.gemini_output : 0);
          calls.reads += Number("pinecone_reads" in actual ? actual.pinecone_reads : 0);
        }
        if (name === "reserve_prototype_regulation_provider" && "gemini_calls" in amounts) {
          calls.geminiReservations++;
          if (scenario === "accounting") return { error: true };
          if (scenario === "daily" || scenario === "lifetime" || scenario === "halt") {
            return { data: { reason: scenario === "daily" ? "provider_capacity"
              : scenario === "lifetime" ? "trial_provider_exhausted" : "trial_provider_halted", reset_at } };
          }
        }
        return { data: { reason: null, reset_at } };
      } };
    },
  } as unknown as PublicProviderBudget["db"];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.hostname, "generativelanguage.googleapis.com");
    calls.gemini++;
    if (scenario === "upstream-429") return Response.json({error: { code: 429, message: "fixture limit" }}, { status: 429 });
    if (scenario === "timeout") return new Promise<Response>((_, reject) => {
      init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason), { once: true });
    });
    const prompt = JSON.parse(JSON.parse(String(init?.body)).contents[0].parts[0].text);
    const sections = prompt.evidence?.map((item: { id: string; article: string; takeaway: string }) => ({
      kind: item.article === "12" ? "documents" : "procedure", evidenceIds: [item.id], takeaway: item.takeaway,
    }));
    const text = JSON.stringify(sections ? { sections } : {
      language: "en", answerLanguage: "en", intents: ["other"], scope: "indonesian_export", product: null,
      hsCode: null, destination: null, date: null, standaloneQuestion: prompt.question,
      semanticQuery: "ketentuan ekspor", keywordQueries: ["ketentuan ekspor"],
    });
    return Response.json({ candidates: [{ content: { role: "model", parts: [{ text }] } }],
      ...(scenario !== "missing-usage" && { usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 25, thoughtsTokenCount: 5 } }) });
  });
  async function run(query: string, evidence: Search["evidence"], mode = "available", requireHints = false) {
    scenario = mode;
    const budget = new PublicProviderBudget(db, signal, "production", "free", undefined, true);
    const runtime = { cacheScope: [], async search(input, meter, options) {
      const embedding = await meter.reserve({ embedding_calls: 1, embedding_tokens: 512 });
      calls.embedding++;
      await meter.record(embedding, { embedding_calls: 1, embedding_tokens: 12 });
      const vector = await meter.reserve({ pinecone_queries: 1, pinecone_reads: 25 });
      calls.pinecone++;
      await meter.record(vector, { pinecone_queries: 1, pinecone_reads: 1 });
      const rows = requireHints && !options?.hints ? [] : evidence;
      return { query: input.query, evidence: rows, mode: "current", asOf: "2026-12-13", warnings: [], retrieval: "hybrid" } as unknown as Search;
    } } satisfies Pick<Runtime, "search" | "cacheScope">;
    return researchRegulation(askInput.parse({ query }), runtime as unknown as Runtime, signal, {}, budget);
  }
  return { run, calls };
}

test("Gemini exhaustion retains metered hybrid evidence and accounting errors fail closed", async (t) => {
  const { run, calls } = fixture(t);
  for (const denial of ["daily", "lifetime", "upstream-429"]) {
    const result = await run(reference, [documents], denial);
    assert.notEqual(researchTrialOutcome(result), "supported");
    assert.equal(result.answer.citations[0].sourceUrls[0], officialUrl);
    assert.equal(result.answer.retrieval, "hybrid");
    assert.equal(result.generationFailure, denial === "upstream-429" ? "provider_rate_limit" : "budget_unavailable");
  }
  assert.equal(calls.pinecone, 3);
  assert.equal(calls.gemini, 1);
  for (const failure of ["accounting", "halt", "settlement", "missing-usage"]) {
    await assert.rejects(run(reference, [documents], failure), /public_ai_meter_unavailable|trial_provider_halted/);
  }
  const realTimeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    if (ms !== 12_000) return realTimeout(ms);
    const deadline = new AbortController();
    setTimeout(() => deadline.abort(new DOMException("fixture deadline", "TimeoutError")), 20);
    return deadline.signal;
  });
  const timedOut = await run(reference, [documents], "timeout");
  assert.equal(timedOut.generationFailure, "provider_timeout");
  assert.equal(timedOut.answer.citations.length, 1);
});

test("Gemini hints only retry retrieval after an empty first pass and a successful reservation", async (t) => {
  const { run, calls } = fixture(t);
  const query = "Gimana proses submit shipment buat ekspor?";
  const denied = await run(query, [peb], "daily", true);
  assert.equal(denied.generationFailure, "budget_unavailable");
  assert.equal(denied.answer.citations.length, 0);
  assert.equal(calls.pinecone, 1);
  assert.equal(calls.gemini, 0);
  const found = await run(query, [peb], "available", true);
  assert.equal(found.answer.interpretation, "gemini");
  assert.equal(found.answer.citations.length, 1);
  assert.equal(calls.pinecone, 3);
  assert.equal(calls.gemini, 1);
});

test("research benchmark replays beginner questions and controls with fixed evidence and provider responses", async (t) => {
  const { run, calls } = fixture(t);
  const cases = [
    { query: "What basic documents do I need to start exporting?", rows: [documents, peb], complete: true },
    { query: "Dokumen apa saja yang diperlukan untuk ekspor?", rows: [documents, peb], complete: true },
    { query: "How do I start exporting from Indonesia?", rows: [documents, peb], complete: false },
    { query: "Apa itu PEB dan kapan saya membutuhkannya?", rows: [peb], complete: false },
    { query: "What permits do I need to export?", rows: [peb], complete: false },
    { query: "What documents do I need to export green coffee?", rows: [documents, peb], complete: false },
    { query: "What documents are needed to export to Japan?", rows: [documents, peb], complete: false },
    { query: "When was the first law on exports enacted in 1900?", rows: [], complete: false },
    { query: reference, rows: [documents], complete: true },
  ];
  for (const mode of ["optional", "no-key"] as const) {
    if (mode === "no-key") delete process.env.GEMINI_API_KEY;
    const initial = { ...calls };
    const times = [];
    let supported = 0;
    let falseSupported = 0;
    let citationSections = 0;
    let restored = 0;
    for (const row of cases) {
      const started = performance.now();
      const result = await run(row.query, row.rows);
      times.push(performance.now() - started);
      const outcome = researchTrialOutcome(result);
      if (outcome === "supported") supported++;
      else restored++;
      if (!row.complete && outcome === "supported") falseSupported++;
      for (const id of result.answer.sections.flatMap((section) => section.evidenceIds)) {
        const citation = result.answer.citations.find((item) => item.id === id);
        assert.ok(row.rows.some((source) => source.text === citation?.text && citation.sourceUrls[0] === officialUrl));
        citationSections++;
      }
    }
    const usage = Object.fromEntries(Object.entries(calls).map(([key, value]) => [key, value - initial[key as keyof typeof calls]]));
    t.diagnostic(JSON.stringify({ mode, cases: cases.length, supported, restored, falseSupported, citationSections,
      medianMs: times.sort((a, b) => a - b)[Math.floor(times.length / 2)].toFixed(2), usage }));
    if (!process.env.REGULATION_LEGACY_BENCHMARK) {
      assert.equal(supported, mode === "optional" ? 3 : 2);
      assert.equal(falseSupported, 0);
      if (mode === "no-key") assert.equal(usage.gemini, 0);
    }
  }
});
