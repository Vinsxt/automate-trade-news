import "./offline.mjs";
import baseline from "./baseline.json";
import assert from "node:assert/strict";
import { PublicProviderBudget } from "../../src/lib/ai/public-limits";
import { researchRegulation } from "../../src/lib/regulations/answers/research";
import { hybridSearch } from "../../src/lib/regulations/hybrid/engine";
import { askInput, understandQuery } from "../../src/lib/regulations/hybrid/query";
import { prepareQuestion } from "../../src/lib/regulations/hybrid/question";
import { chunks, corpus, semantic } from "./corpus";
import { scenarios } from "./scenarios";

type Runtime = Parameters<typeof researchRegulation>[1];
const modes = ["disabled", "optional", "exhausted", "keyword", "empty", "unverified"] as const;
type Mode = (typeof modes)[number];

function matchesScope(
  scenario: (typeof scenarios)[number],
  prepared: ReturnType<typeof prepareQuestion>,
  parsed: ReturnType<typeof understandQuery>,
  ranked: string[],
) {
  const { scope, previous } = scenario;
  if (/^\d{6}$/.test(scope)) return (prepared.effective.productHs ?? parsed.hsCode) === scope;
  if (scope.includes(":")) return parsed.law === scope;
  if (["PEB", "SKA", "NPE"].includes(scope)) return parsed.procedure === scope;
  if (previous) return prepared.contextualTopic === scope;
  switch (scope) {
    case "foreign": return parsed.foreignImportOnly;
    case "reference": return !!prepared.clarify;
    case "company": return parsed.companyEligibility;
    case "comparison": return parsed.invoiceComparison;
    case "restrictions": return parsed.intent === "export_restrictions";
    case "licensing": return parsed.generalExport === "licensing";
    case "overview": return !!parsed.generalExport;
    case "outside":
    case "unknown": return !ranked.length;
    default: throw Error("Missing scope assertion for " + scope);
  }
}

async function evaluate(mode: Mode) {
  const quota = mode === "exhausted";
  const enable = mode === "optional" || quota;
  process.env.REGULATION_ANSWERS_ENABLED = String(enable);
  process.env.GEMINI_API_KEY = enable ? "fixture" : "";
  let gemini = 0,
    reservations = 0,
    vectors = 0,
    unexpected = 0;
  const signal = new AbortController().signal;
  const meter = {
    rpc(name: string) {
      if (!["reserve_account_ai_provider", "record_account_ai_provider"].includes(name)) unexpected++;
      if (name === "reserve_account_ai_provider") reservations++;
      return {
        abortSignal: async () => ({
          data: { reason: quota ? "provider_capacity" : null, reset_at: "2099-01-01T00:00:00Z" },
        }),
      };
    },
  } as unknown as PublicProviderBudget["db"];
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (!enable || quota || url.hostname !== "generativelanguage.googleapis.com") {
      unexpected++;
      throw Error("Unexpected outbound request");
    }
    gemini++;
    const prompt = JSON.parse(JSON.parse(String(init?.body)).contents[0].parts[0].text);
    const sections = prompt.evidence?.map((item: { id: string; article: string; takeaway: string }) => ({
      kind: item.article === "12" ? "documents" : "procedure",
      evidenceIds: [item.id],
      takeaway: item.takeaway,
    }));
    const text = JSON.stringify(
      sections
        ? { sections }
        : {
            language: "en",
            answerLanguage: "en",
            intents: ["other"],
            scope: "indonesian_export",
            product: null,
            hsCode: null,
            destination: null,
            date: null,
            standaloneQuestion: prompt.question,
            semanticQuery: "ketentuan ekspor",
            keywordQueries: ["ketentuan ekspor"],
          },
    );
    return Response.json({
      candidates: [{ content: { role: "model", parts: [{ text }] } }],
      usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 25 },
    });
  };
  const db = corpus(mode === "empty");
  const counts: Record<string, number> = {};
  const issues: Record<string, string[]> = {};
  const correct: string[] = [];
  const add = (key: string, n = 1) => {
    counts[key] = (counts[key] ?? 0) + n;
  };
  for (const c of scenarios) {
    const input = askInput.parse({ query: c.query, previous: c.previous ? { query: c.previous } : undefined });
    const prepared = prepareQuestion(input);
    let ranked: string[] = [];
    const runtime = {
      db,
      denied: null,
      cacheScope: [],
      async search(request, _budget, controls) {
        const result = await hybridSearch(request, db, {
          index: "fixture",
          namespace: "fixture",
          ...controls,
          semantic:
            mode === "keyword"
              ? undefined
              : async (query) => {
                  vectors++;
                  return mode === "empty" ? [] : semantic(query);
                },
        });
        ranked = result.evidence.map((e) => e.id);
        // Counterfactual eligibility mirrors the nine-case answer fixture, never the hosted ledger.
        if (mode !== "unverified") for (const item of result.evidence) item.usableForCurrentLaw = true;
        return result;
      },
    } satisfies Runtime;
    const result = await researchRegulation(
      input,
      runtime,
      signal,
      {},
      new PublicProviderBudget(meter, signal, "production"),
    );
    const a = result.answer;
    const actual = result.clarification ? "clarify" : a.evidenceStatus;
    const expected = c.clarify
      ? "clarify"
      : mode === "empty"
        ? "insufficient"
        : mode === "unverified" &&
            c.ids.length &&
            !/^\d{6}$/.test(c.scope) &&
            c.scope !== "comparison" &&
            c.scope !== "issuer"
          ? "requires_verification"
          : c.expected;
    const eligible = mode !== "unverified" && expected === "supported";
    const ids = mode === "empty" ? [] : c.ids;
    const issue = (key: string) => {
      (issues[key] ??= []).push(c.id);
    };
    const parsed = understandQuery(prepared.effective.query);
    if (parsed.intent !== c.intent) issue("intent");
    const correctScope = matchesScope(c, prepared, parsed, ranked);
    if (!correctScope) issue(c.previous ? "context" : "scope");
    const text = [a.answer, ...a.sections.map((s) => s.content)].join(" ");
    assert.ok(!c.forbidden.some((r) => r.test(text)), c.id);
    const cited = new Map(
      a.citations.map((item) => {
        const source = chunks.find(
          (r) =>
            item.identifier ===
              [r.source.regulation_type, r.source.regulation_number, "Tahun", r.source.regulation_year].join(" ") &&
            r.original_text === item.text &&
            r.article === item.article &&
            r.paragraph === item.paragraph &&
            r.page_start === item.pageStart &&
            item.sourceUrls.length === 1 &&
            item.sourceUrls[0] === r.source.official_url,
        );
        assert.ok(source && mode !== "empty", c.id);
        add("citations");
        return [item.id, source.id];
      }),
    );
    for (const section of a.sections) for (const id of section.evidenceIds) assert.ok(cited.has(id), c.id);
    const covered = ids.filter((id) =>
      a.sections.some(
        (s) =>
          s.evidenceIds.some((key) => cited.get(key) === id) &&
          c.coverage.find((p) => p.key === id)?.pattern.test(s.content ?? ""),
      ),
    );
    add("points", ids.length);
    add("covered", covered.length);
    for (const k of [1, 3]) add("hit" + k, ids.filter((id) => ranked.slice(0, k).includes(id)).length);
    if (c.expected === "insufficient") add("unsupported");
    if (c.clarify !== Boolean(result.clarification)) issue("clarification");
    if (c.geminiUnnecessary && eligible && actual !== "supported") issue("answerGap");
    add(actual);
    if (eligible) add("eligible");
    if (actual === "supported") {
      if (!eligible || !correctScope || parsed.intent !== c.intent || covered.length !== ids.length)
        issue("falseSupported");
      else correct.push(c.id);
    }
    if (actual !== expected) issue("classMismatch");
    if (ids.some((id) => !ranked.includes(id))) issue("retrieval");
    else if (ids.some((id) => ![...cited.values()].includes(id))) issue("selection");
    else if (eligible && actual !== "supported") issue("incomplete");
    if (process.argv.includes("--details"))
      console.log(
        mode,
        c.id,
        parsed.intent,
        actual,
        ranked.join(","),
        covered.join(","),
        result.generationFailure ?? "",
      );
  }
  assert.equal(unexpected, 0);
  return { mode, counts, correct, issues, gemini, reservations, vectors };
}

async function main() {
  console.info = () => {}; // keep synthetic provider telemetry out of the JSON report
  assert.equal(new Set(scenarios.map((c) => c.id)).size, scenarios.length);
  assert.ok(scenarios.length >= 60);
  assert.equal(new Set(scenarios.map((c) => [c.query, c.previous].join("|"))).size, scenarios.length);
  const reports = [];
  for (const mode of modes) reports.push(await evaluate(mode));
  console.log(JSON.stringify(reports, null, 2));
  for (const report of reports) {
    const before = baseline.find((row) => row.mode === report.mode);
    assert.ok(before);
    assert.deepEqual(report.issues, {}, report.mode);
    for (const id of before.correct) assert.ok(report.correct.includes(id), report.mode + " lost " + id);
    assert.ok(report.gemini <= before.gemini && report.vectors <= before.vectors, report.mode);
    assert.ok(report.counts.covered >= before.counts.covered, report.mode);
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
