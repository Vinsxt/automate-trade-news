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
  const request = (kind: string, evidenceId: string, takeaway = evidence[0].takeaway) =>
    JSON.stringify({ sections: [{ kind, evidenceIds: [evidenceId], takeaway }] });
  const chosen = validateSelection(request("documents", "S1"), evidence, base.query);
  const answer = answerFromEvidence(base, evidence, chosen);
  assert.equal(answer.evidenceStatus, "supported");
  assert.equal(answer.sections[0].title, "Required documents");
  assert.match(answer.citations[0].text, /Kecuali/);
  assert.equal(answer.sections[0].content, evidence[0].takeaway);
  assert.throws(() => validateSelection(request("documents", "S2"), evidence));
  assert.throws(() => validateSelection(request("licensing", "S1"), evidence));
  assert.throws(() => validateSelection(request("documents", "S1", "All products can be exported without a permit."), evidence),
    /unsupported_regulatory_claim/);
  const mixed = JSON.stringify({ sections: [
    { kind: "documents", evidenceIds: ["S1"], takeaway: "All products can be exported without a permit." },
    { kind: "documents", evidenceIds: ["S1"], takeaway: evidence[0].takeaway },
  ] });
  assert.deepEqual(validateSelection(mixed, evidence, base.query, true), chosen);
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
