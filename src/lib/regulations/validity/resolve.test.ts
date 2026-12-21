import assert from "node:assert/strict";
import test from "node:test";
import { resolveRegulationCorpus, type RegulationRecord, type StatusEvidence } from "./resolve";
import { seedEvidence } from "./seed-evidence";

const asOf = "2026-12-02";
function doc(id: string, number: string, year: number, category = "legislation"): RegulationRecord {
  return { id, title: id, category, number, year, type: "Permendag", firstDiscoveredAt: "2026-09-02", lastCheckedAt: asOf };
}

function evidence(documentId: string, patch: Partial<StatusEvidence> = {}): StatusEvidence {
  return { documentId, sourceUrl: `https://peraturan.bpk.go.id/Details/${documentId}`,
    observedAt: "2026-12-01T18:00:00Z", verifiedOn: asOf, reportedStatus: "Berlaku",
    effectiveOn: "2000-01-01", enactedOn: null, promulgatedOn: null, expiresOn: null,
    publishedOn: null, updatedOn: null, relationships: [], ...patch };
}

test("old foundational legislation remains eligible and missing dates stay missing", () => {
  const documents = [doc("foundational", "1", 2000), doc("unknown-date", "2", 2000), doc("unknown-status", "3", 2000)];
  const graph = resolveRegulationCorpus({ documents, observations: [
    evidence("foundational"), evidence("unknown-date", { effectiveOn: null, promulgatedOn: "2000-01-01", publishedOn: "2000-01-01" }),
    evidence("unknown-status", { reportedStatus: null, verifiedOn: null }),
  ], asOf, freshnessDays: 30 });
  assert.equal(graph.applicability("foundational")?.usableForCurrentLaw, true);
  assert.equal(graph.applicability("unknown-date")?.dates.effectiveOn, null);
  assert.equal(graph.applicability("unknown-date")?.usableForCurrentLaw, false);
  assert.equal(graph.applicability("unknown-status")?.status, "UNKNOWN");
});

test("resolves forward and inverse amendment links, and preserves the unaffected base provisions", () => {
  const documents = [doc("base", "23", 2023), doc("fifth", "12", 2026)];
  const base = evidence("base", { relationships: [
    { type: "amended_by", identifier: "Permendag No. 12 Tahun 2026", locator: "Diubah dengan" },
  ] });
  const fifth = evidence("fifth", { effectiveOn: "2026-04-29", relationships: [
    { type: "amends", identifier: "Permendag 23/2023", locator: "Pasal I", provisions: [
      { operation: "replace", annex: "IV" }, { operation: "insert", article: "51B" },
      { operation: "amend", article: "7", paragraph: "2" },
    ] },
  ] });
  const graph = resolveRegulationCorpus({ documents, observations: [fifth, base], asOf, freshnessDays: 30 });
  assert.deepEqual(graph.relatedIds("base"), ["fifth"]);
  assert.deepEqual(graph.relatedIds("fifth"), ["base"]);
  assert.equal(graph.applicability("base")?.status, "ACTIVE");
  assert.equal(graph.applicability("base", { article: "1" })?.usableForCurrentLaw, true);
  assert.equal(graph.applicability("base", { annex: "LAMPIRAN IV" })?.excluded, true);
  assert.equal(graph.applicability("base", { article: "51B" })?.excluded, false);
  assert.equal(graph.applicability("base", { article: "7", paragraph: "1" })?.excluded, false);
  assert.equal(graph.applicability("base", { article: "7", paragraph: "1" })?.usableForCurrentLaw, false);
  const incomplete = resolveRegulationCorpus({ documents: documents.slice(0, 1), observations: [base], asOf, freshnessDays: 30 });
  assert.ok(incomplete.applicability("base")?.warnings.includes("unresolved_relationship"));
});

test("confirmed repeal and expiration are excluded, and a scheduled repeal does not apply early", () => {
  const documents = [doc("old", "1", 2001), doc("future", "2", 2026), doc("repealed", "3", 2003),
    doc("expired", "4", 2004), doc("guidance", "5", 2026, "faq")];
  const observations = [
    evidence("old"), evidence("future", { effectiveOn: "2026-12-05", relationships: [
      { type: "revokes", identifier: "Permendag 1/2001", locator: "Mencabut" },
    ] }), evidence("repealed", { reportedStatus: "Dicabut" }), evidence("expired", { expiresOn: "2026-12-01" }),
    evidence("guidance", { reportedStatus: null, verifiedOn: null, publishedOn: "2025-01-01", relationships: [
      { type: "references", identifier: "Permendag 3/2003", locator: "Dasar Hukum" },
    ] }),
  ];
  const graph = resolveRegulationCorpus({ documents, observations, asOf, freshnessDays: 30 });
  assert.equal(graph.applicability("old")?.usableForCurrentLaw, true);
  assert.equal(graph.applicability("future")?.status, "NOT_YET_EFFECTIVE");
  assert.equal(graph.applicability("future")?.excluded, true);
  assert.equal(graph.applicability("repealed")?.status, "REPEALED");
  assert.equal(graph.applicability("repealed")?.excluded, true);
  assert.equal(graph.applicability("expired")?.status, "EXPIRED");
  assert.ok(graph.applicability("guidance")?.warnings.includes("guidance_cites_changed_law"));
  assert.equal(graph.applicability("guidance")?.usableForCurrentLaw, false);
  assert.equal(resolveRegulationCorpus({ documents, observations, asOf: "2026-12-05", freshnessDays: 30 })
    .applicability("old")?.excluded, true);
});

test("historical queries do not backdate undated status changes", () => {
  const documents = [doc("law", "1", 2021)];
  const observations = [
    evidence("law", { observedAt: "2025-01-01T01:00:00Z", verifiedOn: "2025-01-01" }),
    evidence("law", { reportedStatus: "Dicabut" }),
  ];
  const after = resolveRegulationCorpus({ documents, observations, asOf, freshnessDays: 30 });
  const before = resolveRegulationCorpus({ documents, observations, asOf: "2025-05-01", freshnessDays: 30, historical: true });
  assert.equal(after.applicability("law")?.status, "REPEALED");
  assert.equal(before.applicability("law")?.status, "ACTIVE");
  assert.equal(before.applicability("law")?.usableForCurrentLaw, false);
});

test("historical queries exclude an instrument that had yet to be promulgated even if its effective date is unverified", () => {
  const documents = [doc("base", "1", 2022), doc("future", "5", 2026)];
  const observations = [
    evidence("base"),
    evidence("future", { effectiveOn: null, promulgatedOn: "2026-03-26", relationships: [
      { identifier: "Permendag 1 Tahun 2022", type: "amends", locator: "Pasal I" },
    ] }),
  ];
  const graph = resolveRegulationCorpus({ documents, observations, asOf: "2024-12-01", freshnessDays: 30, historical: true });
  assert.equal(graph.applicability("future")?.status, "NOT_YET_EFFECTIVE");
  assert.equal(graph.applicability("future")?.excluded, true);
  assert.deepEqual(graph.applicability("base")?.related, []);
});

test("a recent check does not extend status freshness and opposite official labels conflict", () => {
  const documents = [doc("stale", "1", 2021), doc("conflict", "2", 2021)];
  const observations = [
    evidence("stale", { observedAt: "2026-10-15T01:00:00Z", verifiedOn: "2026-10-15" }),
    evidence("stale", { observedAt: "2026-10-16T01:00:00Z", verifiedOn: null, reportedStatus: null }),
    evidence("conflict"), evidence("conflict", { sourceUrl: "https://jdih.kemendag.go.id/peraturan/conflict", reportedStatus: "Dicabut" }),
  ];
  const graph = resolveRegulationCorpus({ documents, observations, asOf, freshnessDays: 30 });
  const stale = graph.applicability("stale");
  assert.equal(stale?.lastCheckedAt, asOf);
  assert.equal(stale?.lastVerifiedOn, "2026-10-15");
  assert.ok(stale?.warnings.includes("status_needs_reverification"));
  assert.equal(graph.applicability("conflict")?.status, "UNKNOWN");
  assert.equal(graph.applicability("conflict")?.usableForCurrentLaw, false);
  assert.ok(graph.applicability("conflict")?.warnings.includes("conflicting_official_metadata"));
});

test("reports the official Permendag 23/2023 date discrepancy and records the signed repeal", () => {
  const documents = [doc("base", "23", 2023), doc("predecessor", "19", 2021), doc("coal", "15", 2026)];
  const observations = [
    evidence("base", { effectiveOn: "2023-07-10" }),
    evidence("predecessor", { observedAt: "2022-01-01T01:00:00Z", verifiedOn: "2022-01-01" }),
    evidence("coal", { effectiveOn: "2026-06-01", relationships: [
      { type: "revokes", identifier: "Permendag 23/2023", locator: "CATATAN", scope: "partial",
        provisions: [{ operation: "remove", annex: "I", qualifier: "Ekspor Batubara" }] },
    ] }),
  ];
  const extracted = seedEvidence(documents);
  const graph = resolveRegulationCorpus({ documents, observations, extracted, asOf, freshnessDays: 30 });
  const base = graph.applicability("base", { annex: "Lampiran I" });
  assert.equal(base?.dates.effectiveOn, null);
  assert.deepEqual(base?.conflicts.find((field) => field.field === "effectiveOn")?.values.map(({ value }) => value).sort(),
    ["2023-07-10", "2023-07-19"]);
  assert.equal(base?.status, "ACTIVE");
  assert.equal(base?.excluded, false);
  assert.ok(base?.warnings.includes("provision_scope_requires_review"));
  assert.equal(graph.applicability("predecessor")?.status, "REPEALED");
  const uncertain = resolveRegulationCorpus({ documents, observations, extracted, asOf: "2023-07-13", freshnessDays: 30, historical: true });
  assert.notEqual(uncertain.applicability("predecessor")?.status, "REPEALED");
});

test("a transition review keeps otherwise active law contextual and later checks cannot refresh history", () => {
  const documents = [doc("boundary", "1", 2000)];
  const observations = [evidence("boundary")];
  const snapshot = { asOf, freshnessDays: 30, documents, observations };
  const review = resolveRegulationCorpus({ ...snapshot, extracted: [{
    documentId: "boundary", url: observations[0].sourceUrl, starts: [], relationships: [],
    review: [{ operation: "transition" }],
  }] }).applicability("boundary");
  assert.equal(review?.excluded, false);
  assert.equal(review?.usableForCurrentLaw, false);
  assert.ok(review?.warnings.includes("transitional_rules_require_review"));
  const earlier = resolveRegulationCorpus({ ...snapshot, historical: true, asOf: "2025-01-01" });
  assert.equal(earlier.applicability("boundary")?.lastVerifiedOn, null);
});

test("PMK 155 commencement and partial repeal are separate from consolidator transition review", () => {
  // Dates and affected articles from PMK 155 pp. 26–27 and the JDIH history.
  // Status observations below are synthetic boundary controls.
  const customs = { ...doc("customs", "155/PMK.04/2022", 2022), type: "PMK" };
  const pipeline = { ...doc("pipeline", "27/PMK.04/2008", 2008), type: "PMK" };
  const old = { ...doc("old", "145/PMK.04/2007", 2007), type: "PMK" };
  const boundary = (date: string) => resolveRegulationCorpus({
    asOf: date, freshnessDays: 30, historical: true, documents: [customs, pipeline, old],
    observations: [evidence("customs", { promulgatedOn: "2022-11-03", effectiveOn: "2023-01-02",
      relationships: [
        { type: "revokes", identifier: "PMK 145/PMK.04/2007", locator: "Pasal 38 a", scope: "document" },
        { type: "revokes", identifier: "PMK 27/PMK.04/2008", locator: "Pasal 38 b", scope: "partial",
          provisions: ["2", "3", "4"].map((article) => ({ operation: "remove", article })) },
      ] })],
  });
  const before = boundary("2023-01-01");
  assert.equal(before.applicability("customs")?.excluded, true);
  assert.equal(before.applicability("old")?.excluded, false);
  assert.equal(before.applicability("pipeline", { article: "2" })?.excluded, false);
  const after = boundary("2023-01-02");
  assert.equal(after.applicability("customs")?.excluded, false);
  assert.equal(after.applicability("old")?.excluded, true);
  assert.equal(after.applicability("pipeline", { article: "2" })?.excluded, true);
  assert.equal(after.applicability("pipeline", { article: "5" })?.excluded, false);
  assert.equal(after.applicability("customs")?.usableForCurrentLaw, false);
});

test("amended rubber exceptions do not replace the separate standard clause", () => {
  const graph = (date: string) => resolveRegulationCorpus({
    documents: [doc("sir", "1", 2026), doc("amendment", "26", 2026)],
    observations: [evidence("sir", { effectiveOn: "2026-01-28" }), evidence("amendment", {
      effectiveOn: "2026-11-12", relationships: [{ type: "amends", identifier: "Permendag 1/2026",
        locator: "Pasal I", scope: "partial", provisions: [{ operation: "insert", article: "13", paragraph: "2a" }] }],
    })], asOf: date, freshnessDays: 30, historical: true,
  });
  assert.ok(!graph("2026-11-11").applicability("sir", { article: "13" })?.warnings.includes("provision_scope_requires_review"));
  assert.ok(graph("2026-11-12").applicability("sir", { article: "13" })?.warnings.includes("provision_scope_requires_review"));
  assert.ok(!graph("2026-11-12").applicability("sir", { article: "4" })?.warnings.includes("provision_scope_requires_review"));
});
