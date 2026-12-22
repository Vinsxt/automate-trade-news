import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { understandQuery } from "../../../src/lib/regulations/hybrid/query";
import type { researchRegulation } from "../../../src/lib/regulations/answers/research";
import cases from "./cases.json";

type Result = Awaited<ReturnType<typeof researchRegulation>>["answer"] & { ms: number; id: string; goal: string };
const baseline = process.argv.includes("--baseline");
const rows = readFileSync(process.argv[2], "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as Result);
assert.deepEqual(
  rows.map((r) => [r.id, r.query, r.goal]),
  cases.map((c) => c.slice(0, 3)),
);
const counts: Record<string, number> = {};
function add(key: string, n = 1) {
  counts[key] = (counts[key] ?? 0) + n;
}
const misses: string[] = [];
const supports = new Set(["A1", "B1", "E20", "E24", "E29"]);
const match: Record<string, RegExp> = {
  PEB: /kantor pabean|customs office/i,
  NPE: /kawasan pabean|customs area/i,
  SKA: /surat keterangan asal/i,
  checklist: /invoice.*packing list/i,
  invoice: /harga|prices/i,
  packing: /berat|weights/i,
};
for (const r of rows) {
  const { id, goal } = r;
  const sections = r.sections.filter((s) => s.content);
  const text = sections.map((s) => s.content).join(" ");
  const gaps = r.missingInformation.join(" ");
  add(r.clarification ? "clarify" : r.evidenceStatus);
  for (const c of r.citations) {
    assert.ok(
      c.text && c.sourceUrls.length && c.sourceUrls.every((url) => /^https:\/\/[\w.-]+\.go\.id\//.test(url)),
      id,
    );
    add("sources");
  }
  for (const section of sections) {
    assert.ok(section.evidenceIds.length, id);
    for (const ref of section.evidenceIds) {
      const c = r.citations.find((c) => c.id === ref);
      assert.ok(c, id);
      if (!baseline && c.binding && !c.current)
        assert.match(section.content!, /pencabutan|repeals|applicability|periksa dulu/i, id);
      add("links");
    }
  }
  if (r.evidenceStatus === "supported") {
    assert.ok(supports.has(id) && sections.length && !gaps && r.citations.every((c) => c.current), id);
    supports.delete(id);
  }
  const names = goal.split(",").filter((n) => n in match);
  let covered = 0;
  for (const name of names) {
    if (!baseline)
      assert.ok(
        understandQuery(r.query).requested.some((e) => e === name),
        id,
      );
    add("entities");
    const found = sections.some(
      (s) =>
        match[name].test(s.content!) &&
        s.evidenceIds.some((ref) => {
          const c = r.citations.find((c) => c.id === ref)!;
          if (name === "NPE") return /Nota Pelayanan Ekspor/.test(c.text) && c.article === "1" && !c.current;
          if (name === "PEB") return c.article === "2" && /Kantor Pabean/.test(c.text);
          return match[name].test(c.text);
        }),
    );
    if (found) covered++;
    if (names.length > 1) {
      add("requestedAcrossComparisons");
      if (found) add("linkedAcrossComparisons");
    }
    if (!baseline && !found) assert.ok(name === "SKA" && /SKA/.test(gaps), id);
  }
  if (goal === "start" || goal === "clarify" || goal === "permit" || goal === "context") {
    const appropriate =
      goal === "start"
        ? /produk.*negara|product.*country/i.test(gaps)
        : goal === "clarify"
          ? r.clarification
          : goal === "permit"
            ? /bentuk produk/.test(gaps) && /tujuan/.test(gaps)
            : r.facts.destination === "jepang" &&
              !/tujuan/.test(gaps) &&
              (r.facts.hsCode ? !!text : /bentuk produk/.test(gaps));
    add("clarificationChecks");
    if (appropriate) add("appropriate");
    if (!baseline) assert.ok(appropriate, id);
  }
  const useful = names.length
    ? covered > 0
    : goal === "start" || goal === "docs"
      ? match.PEB.test(text) && match.checklist.test(text)
      : goal === "shipment" || goal === "switch"
        ? match.checklist.test(text) &&
          /karantina/i.test(text) &&
          /perizinan/.test(gaps) &&
          (goal === "shipment"
            ? r.facts.destination === "jepang" && r.facts.hsCode === "090111"
            : r.facts.hsCode === "180500" && r.facts.destination === "jepang" && /menyamakan/.test(gaps))
        : goal === "cost"
          ? /rincian tarif dan waktu/.test(gaps)
          : goal === "time"
            ? /waktu terbit/.test(gaps)
            : goal === "foreign"
              ? /confirm destination import rules/i.test(r.answer)
              : goal === "permit" || goal === "context"
                ? /bentuk produk/.test(gaps) || match.checklist.test(text)
                : goal === "clarify"
                  ? r.clarification
                  : goal === "exact" && /60/.test(text);
  if (!baseline && goal === "shipment") assert.equal(r.facts.processing, "unroasted");
  if (!baseline && goal === "switch") assert.doesNotMatch(r.researchContext?.query ?? "", /kopi|disangrai|090111/i);
  if (useful) add("useful");
  else misses.push(id);
}
const times = rows.map((r) => r.ms).sort((a, b) => a - b);
console.log({
  counts,
  misses,
  median: (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2,
  p95: times[Math.ceil(0.95 * times.length) - 1],
});
assert.equal(supports.size, 0);
if (!baseline) assert.deepEqual(misses, []);
