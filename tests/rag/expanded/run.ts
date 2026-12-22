import "../offline.mjs";
import assert from "node:assert/strict";
import { isolated } from "./local.mjs";
import { seed, adapter } from "./adapter";
import { rows, asOf } from "./inventory";
import baseline from "./baseline.json";
import { loadRegulationValidity } from "../../../src/lib/regulations/validity/retrieval";
import { questions } from "./questions";
import { researchRegulation } from "../../../src/lib/regulations/answers/research";
import { hybridSearch } from "../../../src/lib/regulations/hybrid/engine";
import { askInput } from "../../../src/lib/regulations/hybrid/query";
import { PublicProviderBudget } from "../../../src/lib/ai/public-limits";

type PG = Parameters<typeof seed>[0];
const modes = ["postgres", "semantic", "hybrid", "semanticDown", "geminiDown", "noStatus"] as const;
type Mode = (typeof modes)[number];
// Deterministic, deliberately noisy term overlap, independent of gold labels.
function fixture(query: string, n: number) {
  const tokens = Array.from(new Set(query.toLowerCase().match(/[a-z]{3,}/g) ?? []));
  return rows
    .map((r) => ({ id: r.id, score: tokens.filter((t) => r.original_text.toLowerCase().includes(t)).length }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, n);
}
async function benchmark(pg: PG, mode: Mode) {
  const counts: Record<string, number> = {};
  const add = (k: string, n = 1) => (counts[k] = (counts[k] ?? 0) + n);
  const latency: number[] = [];
  const details = [];
  const failure = mode === "geminiDown";
  process.env.REGULATION_ANSWERS_ENABLED = String(failure);
  process.env.GEMINI_API_KEY = failure ? "fixture" : "";
  globalThis.fetch = async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (!failure || url.hostname !== "generativelanguage.googleapis.com") {
      add("unexpected");
      throw Error("Unexpected request");
    }
    add("mock503");
    return new Response(null, { status: 503 });
  };
  for (const [id, query, labels, previous] of questions) {
    const targets = labels.map((label) => {
      const hits = rows.filter((r) => r.label.startsWith(label));
      assert.equal(hits.length, 1, label);
      return hits[0];
    });
    const pool = new Set<string>();
    const db = adapter(pg, mode === "semantic", pool, mode === "noStatus");
    const signal = new AbortController().signal;
    const meter = {
      rpc(name: string) {
        assert.match(name, /^(reserve|record)_account_ai_provider$/);
        return { abortSignal: async () => ({ data: { reason: null, reset_at: "2099-01-01T00:00:00Z" } }) };
      },
    } as unknown as PublicProviderBudget["db"];
    let ranked: Awaited<ReturnType<typeof hybridSearch>>["evidence"] = [];

    const result = await researchRegulation(
      askInput.parse({ query, previous: previous ? { query: previous } : undefined }),
      {
        db,
        cacheScope: [],
        denied: null,
        async search(request, _budget, controls) {
          const start = performance.now();
          const found = await hybridSearch({ ...request, mode: "current", asOf }, db, {
            ...controls,
            index: "fixture",
            namespace: "fixture",
            semantic:
              mode === "postgres"
                ? undefined
                : async (q, n) => {
                    if (mode === "semanticDown") throw Error("offline");
                    const hits = fixture(q, n);
                    for (const h of hits) pool.add(h.id);
                    return hits;
                  },
          });
          ranked = found.evidence;
          latency.push(performance.now() - start);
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
    assert.notEqual(status, "supported", id);
    const cited = new Map(
      a.citations.map((c) => {
        const row = rows.find((r) => r.original_text === c.text);
        assert.ok(
          row &&
            row.article === c.article &&
            row.paragraph === c.paragraph &&
            row.page_start === c.pageStart &&
            row.annex === c.annex &&
            c.identifier ===
              [row.source.regulation_type, row.source.regulation_number, "Tahun", row.source.regulation_year].join(
                " ",
              ) &&
            c.sourceUrls.length === 1 &&
            c.sourceUrls[0] === row.source.official_url,
          id,
        );
        assert.ok(
          ranked.some((r) => r.id === row.id),
          id,
        );
        add("traced");
        if (targets.includes(row)) add("selected");
        return [c.id, row];
      }),
    );
    for (const s of a.sections) for (const key of s.evidenceIds) assert.ok(cited.has(key));
    if (mode === "postgres") {
      // First RPC order, before client-side product expansion, fusion or filtering.
      const sql = [...pool];
      for (const k of [1, 3, 5]) add("sql" + k, targets.filter((r) => sql.slice(0, k).includes(r.id)).length);
    }
    if (pool.size > 5) add("wide");
    if (targets.length) {
      add("queries");
      const rank = ranked.findIndex((r) => targets.some((t) => t.id === r.id));
      add("rr", rank < 0 ? 0 : 1 / (rank + 1));
      for (const t of targets) {
        add("targets");
        const i = ranked.findIndex((r) => r.id === t.id);
        for (const k of [1, 3, 5]) add("r" + k, Number(i >= 0 && i < k));
        if (t.source.name === "PMK 68/2025" && mode !== "noStatus") {
          add("applicable");
          add("appHit", Number(i >= 0 && i < 5 && ranked[i].usableForCurrentLaw));
        }
        const phrase =
          t.product?.requirement === "inspection"
            ? /KT-\d/
            : t.product?.requirement === "duties"
              ? /bea keluar|export duty/i
              : t.product?.requirement === "certification"
                ? /V-Legal|SNI/i
                : t.product
                  ? /TPP SIR/i
                  : t.label === "licence"
                    ? /certain goods|barang tertentu/i
                    : t.label === "checklist"
                      ? /invoice.*packing list/i
                      : /export declaration|pemberitahuan pabean ekspor/i;
        add(
          "covered",
          Number(a.sections.some((s) => s.evidenceIds.some((k) => cited.get(k) === t) && phrase.test(s.content ?? ""))),
        );
      }
    }
    details.push({
      id,
      status,
      pool: pool.size,
      ranked: ranked.map((r) => rows.find((t) => t.id === r.id)!.label),
      cited: [...cited.values()].map((t) => t.label),
    });
  }
  assert.ok(!counts.unexpected);
  const frozen = baseline.find((entry) => entry.mode === mode)!.counts;
  for (const key of ["r1", "r3", "r5", "rr", "covered", "selected"] as const) {
    assert.ok(counts[key] >= frozen[key], mode + " regressed on " + key);
  }
  assert.equal(counts.targets, frozen.targets);
  assert.ok(counts.wide > 0);
  assert.equal(counts.mock503 ?? 0, failure ? 1 : 0);
  if (mode !== "noStatus") assert.ok(counts.appHit >= frozen.appHit!);
  if (mode === "hybrid" || mode === "postgres") {
    assert.equal(counts.r5, counts.targets);
    assert.ok(counts.covered >= 17);
    assert.ok(counts.selected / counts.traced >= 26 / 41);
  }
  latency.sort((a, b) => a - b);
  return {
    mode,
    counts,
    ms: [0.5, 0.95].map((p) => Number(latency[Math.ceil(p * latency.length) - 1].toFixed(2))),
    details,
  };
}
isolated(async (pg: PG) => {
  console.info = () => {};
  await seed(pg);
  const graph = await loadRegulationValidity(
    { mode: "current", asOf, freshnessDays: 30 }, adapter(pg, false, new Set(), false),
  );
  const usable = rows.filter((r) => graph.applicability(r.document_id, r)?.usableForCurrentLaw);
  assert.equal(usable.length, 11);
  assert.ok(usable.every((r) => r.source.name === "PMK 68/2025"));
  assert.equal(rows.filter((r) => graph.applicability(r.document_id, r)?.excluded).length, 10);
  assert.equal(new Set(questions.map(([id]) => id)).size, questions.length);
  const reports = [];
  for (const mode of modes) reports.push(await benchmark(pg, mode));
  console.log(
    JSON.stringify(
      process.argv.includes("--details") ? reports : reports.map(({ mode, counts, ms }) => ({ mode, counts, ms })),
      null,
      2,
    ),
  );
}).catch((e: Error) => {
  console.error(e);
  process.exitCode = 1;
});
