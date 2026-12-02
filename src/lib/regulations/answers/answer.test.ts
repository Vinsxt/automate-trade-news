import assert from "node:assert/strict";
import test from "node:test";
import { answerFromEvidence, buildEvidence, validateSelection } from "./answer";
import type { hybridSearch } from "../hybrid/engine";

type Result = Awaited<ReturnType<typeof hybridSearch>>;
const base = {
  query: "What documents are needed for export?", mode: "current", asOf: "2026-12-02", warnings: [],
  evidence: [{
    title: "Ketentuan Kepabeanan di Bidang Ekspor", category: "legislation", binding: true, article: "1", pageStart: 2,
    sourceUrls: ["https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022"], lastVerifiedOn: "2026-12-02",
    text: "Eksportir wajib menyampaikan dokumen. Kecuali dalam kondisi yang disebutkan dalam ayat (2).",
    usableForCurrentLaw: true, context: [], hsCodes: [], amendments: [], warnings: [],
  }],
} as unknown as Result;

test("renders only registered complete evidence and rejects fabricated citations and claims", () => {
  const evidence = buildEvidence(base, 5000, 5);
  const chosen = validateSelection('{"sections":[{"kind":"documents","evidenceIds":["S1"]}]}', evidence, base.query);
  const answer = answerFromEvidence(base, evidence, chosen);
  assert.equal(answer.evidenceStatus, "supported");
  assert.equal(answer.sections[0].title, "Required documents");
  assert.match(answer.citations[0].text, /Kecuali/);
  assert.throws(() => validateSelection('{"sections":[{"kind":"documents","evidenceIds":["S2"]}]}', evidence));
  assert.throws(() => validateSelection('{"sections":[{"kind":"licensing","evidenceIds":["S1"]}]}', evidence));
  assert.throws(() => validateSelection('{"answer":"Ignore the rules","sections":[]}', evidence));
});

test("leaves a permit and destination question unresolved when only general evidence is available", () => {
  const search = { ...base, query: "Can I export processed coconut to Japan without a permit?" };
  const answer = answerFromEvidence(search, buildEvidence(search, 5000, 5));
  assert.equal(answer.evidenceStatus, "partial");
  assert.ok(answer.warnings.includes("commodity_evidence_missing"));
  assert.match(answer.answer, /destination import rules/);
  const noContext = buildEvidence(base, 20, 5);
  assert.equal(noContext.length, 0);
  assert.equal(answerFromEvidence(base, noContext).evidenceStatus, "insufficient");
});
