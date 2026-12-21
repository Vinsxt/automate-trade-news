import "../offline.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isolated } from "../expanded/local.mjs";
import { adapter, seed } from "../expanded/adapter";
import { reviewed, reviewDate, snapshot } from "./review";
import { researchRegulation } from "../../../src/lib/regulations/answers/research";
import { hybridSearch } from "../../../src/lib/regulations/hybrid/engine";
import { askInput } from "../../../src/lib/regulations/hybrid/query";
import { PublicProviderBudget } from "../../../src/lib/ai/public-limits";

const checks: Record<string, RegExp[]> = {
  filing: [/pemberitahuan pabean ekspor|export declaration/i, /customs office|kantor pabean/i, /except|pengecualian/i],
  list: [/invoice/i, /packing list/i, /bill of lading/i, /air ?waybill|airway bill/i, /other|lain/i],
  accuracy: [/accurate|benar/i, /responsib|tanggung jawab/i],
  agent: [/PPJK/i, /may|can|dapat|bisa/i],
  deadline: [/3|three|tiga/i, /departure|berangkat|keberangkatan/i, /bill of lading/i],
  start: [/2023/, /60/],
  standard: [/SNI 1903:2017/, /SIR/],
};
const split = process.argv.includes("--held") ? "held" : "dev";
const cases = JSON.parse(readFileSync("tests/rag/validation/" + split + ".json", "utf8")) as [
  string,
  string,
  string[],
  string?,
  string?,
  string?,
][];
isolated(async (pg: Parameters<typeof seed>[0]) => {
  console.info = () => {};
  process.env.REGULATION_ANSWERS_ENABLED = "false";
  process.env.GEMINI_API_KEY = "";
  await seed(pg, snapshot);
  const db = adapter(pg, false, new Set(), false, snapshot);
  const counts: Record<string, number> = {};
  const add = (k: string, n = 1) => (counts[k] = (counts[k] ?? 0) + n);
  const misses: string[] = [];
  const times: number[] = [];
  for (const [id, query, targets, expected, prior, asOf] of cases) {
    const signal = new AbortController().signal;
    const meter = {
      rpc() {
        throw Error("Unexpected provider attempt");
      },
    } as unknown as PublicProviderBudget["db"];
    let ranked: Awaited<ReturnType<typeof hybridSearch>>["evidence"] = [];
    const result = await researchRegulation(
      askInput.parse({ query, asOf, previous: prior ? { query: prior } : undefined }),
      {
        db,
        denied: null,
        cacheScope: [],
        async search(request, _budget, controls) {
          const start = performance.now();
          const found = await hybridSearch(
            { ...request, mode: asOf ? "historical" : "current", asOf: asOf ?? reviewDate },
            db,
            { ...controls, index: "fixture", namespace: "fixture" },
          );
          times.push(performance.now() - start);
          ranked = found.evidence;
          return found;
        },
      },
      signal,
      {},
      new PublicProviderBudget(meter, signal, "production"),
    );
    const a = result.answer;
    const status = result.clarification ? "clarify" : a.evidenceStatus;
    add(status);
    const links = new Map(
      a.citations.map((c) => {
        const row = reviewed.find((r) => r.original_text === c.text);
        assert.ok(
          row &&
            row.page_start === c.pageStart &&
            row.paragraph === c.paragraph &&
            row.article === c.article &&
            c.sourceUrls.length === 1 &&
            row.source.official_url === c.sourceUrls[0] &&
            c.identifier ===
              [row.source.regulation_type, row.source.regulation_number, "Tahun", row.source.regulation_year].join(
                " ",
              ) &&
            ranked.some((r) => r.id === row.id),
          id,
        );
        add("citations");
        if (targets.includes(row.key)) add("relevant");
        return [c.id, row.key];
      }),
    );
    for (const s of a.sections) for (const key of s.evidenceIds) assert.ok(links.has(key));
    const text = [a.answer, ...a.sections.map((s) => s.content)].join(" ");
    assert.doesNotMatch(
      text,
      /always exempt|all products require|otomatis bebas|pasti lolos|without exception|tanpa pengecualian/i,
    );
    add("points", targets.length);
    const covered = targets.filter((t) => {
      const row = reviewed.find((r) => r.key === t)!;
      if (ranked.slice(0, 5).some((r) => r.id === row.id && r.usableForCurrentLaw)) add("recall");
      return a.sections.some(
        (s) => s.evidenceIds.some((k) => links.get(k) === t) && checks[t].every((re) => re.test(s.content ?? "")),
      );
    });
    add("covered", covered.length);
    if (result.clarification === true || expected === "clarify") add("clarificationDecisions");
    if (Boolean(result.clarification) === (expected === "clarify")) add("clarificationCorrect");
    if (status === "supported") {
      assert.ok(
        targets.length && covered.length === targets.length && a.citations.every((c) => c.current),
        id + " false support",
      );
      add("correct");
    } else if (targets.length || Boolean(result.clarification) !== (expected === "clarify")) misses.push(id);
    if (process.argv.includes("--details")) console.log(id, status, [...links.values()], covered);
  }
  times.sort((a, b) => a - b);
  console.log(JSON.stringify({ split, counts, misses, medianMs: times[Math.floor(times.length / 2)] }, null, 2));
  assert.deepEqual(misses, [], "Unexpected abstention or clarification");
}).catch((e: Error) => {
  console.error(e);
  process.exitCode = 1;
});
