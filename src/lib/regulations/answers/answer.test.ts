import assert from "node:assert/strict";
import test from "node:test";
import { answerFromEvidence, buildEvidence, selectDirectEvidence, validateSelection } from "./answer";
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

const paperwork = [
  { ...base.evidence[0], article: "12", identifier: "PMK 155/PMK.04/2022 Tahun 2022", applicability: "general_export" as const,
    text: "kelengkapan pengisian data Pemberitahuan Pabean Ekspor dan dokumen pelengkap pabean. invoice; packing list; bill of lading/airway bill; dokumen pelengkap lainnya" },
  { ...base.evidence[0], article: "2", identifier: "PMK 155/PMK.04/2022 Tahun 2022", applicability: "general_export" as const,
    text: "Barang yang akan diekspor wajib diberitahukan ke Kantor Pabean dengan menggunakan Pemberitahuan Pabean Ekspor." },
];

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

test("rejects invented dates, universal rules and omitted exceptions even with the correct citation", () => {
  const original = "Pasal 2 (1) Barang yang akan diekspor wajib diberitahukan ke Kantor Pabean dengan menggunakan Pemberitahuan Pabean Ekspor.";
  const search = { ...base, query: "Apa itu PEB dan bagaimana prosesnya?", evidence: [{
    ...base.evidence[0], article: "2", identifier: "PMK 155/PMK.04/2022 Tahun 2022", text: original, applicability: "general_export" as const,
  }] };
  const evidence = buildEvidence(search, 5000, 5);
  const [item] = evidence;
  const valid = { kind: "procedure", evidenceIds: ["S1"], takeaway: item.takeaway };
  assert.match(item.takeaway, /Periksa pengecualian/);
  for (const takeaway of [
    item.takeaway + " Berlaku pada 2035-01-01.",
    "Semua ekspor pasti wajib PEB tanpa pengecualian.",
    item.takeaway.replace(" Periksa pengecualian yang berlaku.", ""),
    "Setiap produk memerlukan izin ekspor khusus.",
  ]) {
    const bad = { ...valid, takeaway };
    assert.throws(() => validateSelection(JSON.stringify({ sections: [bad] }), evidence, search.query));
    assert.deepEqual(validateSelection(JSON.stringify({ sections: [bad, valid] }), evidence, search.query, true), [valid]);
  }
});

test("beginner paperwork answers preserve both cited clauses even without Gemini", () => {
  const search = { ...base, query: "what basic documents i need to start exporting?", evidence: paperwork };
  const evidence = buildEvidence(search, 5500, 6);
  const fallback = answerFromEvidence(search, evidence);
  assert.equal(fallback.evidenceStatus, "partial");
  assert.match(fallback.sections.find((section) => section.evidenceIds[0] === "S1")?.content ?? "", /invoice, packing list/);
  assert.match(fallback.sections.find((section) => section.evidenceIds[0] === "S2")?.content ?? "", /export declaration/);
  const chosen = validateSelection(JSON.stringify({ sections: [
    { kind: "documents", evidenceIds: ["S1"], takeaway: evidence[0].takeaway },
  ] }), evidence, search.query);
  assert.equal(answerFromEvidence(search, evidence, chosen, "gemini").sections.length, 2);
  const degraded = answerFromEvidence({ ...search, warnings: ["semantic_search_unavailable"] }, []);
  assert.match(degraded.answer, /Semantic search was unavailable/);
  assert.match(answerFromEvidence(search, []).answer, /insufficient/);
});

test("documents fallback presents the alternatives from a reviewed export quarantine row", () => {
  const search = { ...base, query: "What documents do I need to export green coffee?", evidence: [{
    ...base.evidence[0], article: null, annex: "Lampiran", hsCodes: ["09011120"], pageStart: 331,
    productEvidence: { requirement: "inspection" } as Result["evidence"][number]["productEvidence"],
    text: "Pengeluaran (Ekspor). Kopi Arabika | HS 0901.11.20 | Jenis dokumen yang diterbitkan: KT-1 atau KT-2.",
  }] };
  const answer = answerFromEvidence(search, buildEvidence(search, 5500, 6));
  assert.match(answer.sections[0].content ?? "", /KT-1 or KT-2.*Confirm which document/);
  assert.equal(answer.citations[0].pageStart, 331);
});

test("compound answers keep customs paperwork and conditional licensing distinct from unverified duties", () => {
  const search = { ...base, query: "What documents, permits and taxes do I need to export coffee to Australia?", evidence: [
    { ...base.evidence[0], article: "12", identifier: "PMK 155/PMK.04/2022 Tahun 2022", applicability: "general_export" as const,
      text: "kelengkapan pengisian data Pemberitahuan Pabean Ekspor dan dokumen pelengkap pabean. invoice; packing list; bill of lading/airway bill; dokumen pelengkap lainnya" },
    { ...base.evidence[0], article: "2", identifier: "Permendag 23 Tahun 2023", applicability: "general_export" as const,
      context: [{ text: "neighboring clause ".repeat(500), pageStart: 5, pageEnd: 5 }],
      text: "Dalam hal Ekspor atas barang tertentu, Eksportir wajib memiliki Perizinan Berusaha di bidang Ekspor." },
  ] };
  const result = answerFromEvidence(search, buildEvidence(search, 6500, 6), undefined, "evidence", "en");
  assert.equal(result.evidenceStatus, "partial");
  assert.ok(result.sections.some((section) => section.content?.includes("packing list")));
  assert.ok(result.sections.some((section) => section.content?.includes("for certain goods")));
  assert.ok(result.missingInformation.some((gap) => gap.includes("duties")));
});

test("a complete answer requires a specific grounded answer to the example paperwork question", async () => {
  const { researchOutcome } = await import("./outcome");
  const query = "Dokumen apa saja yang diperlukan untuk ekspor?";
  const search = { ...base, query, evidence: paperwork };
  const evidence = buildEvidence(search, 5500, 6);
  const chosen = validateSelection(JSON.stringify({ sections: [{
    kind: "documents", evidenceIds: ["S1"], takeaway: evidence[0].takeaway,
  }] }), evidence, query);
  const answer = { ...answerFromEvidence(search, evidence, chosen, "gemini"), interpretation: "deterministic" as const };
  assert.equal(researchOutcome({ answer }), "supported");
  assert.equal(researchOutcome({ answer, clarification: true }), "clarification");
  assert.equal(researchOutcome({ answer, generationFailure: "invalid_grounding" }), "invalid_grounding");
  assert.equal(researchOutcome({ answer, generationFailure: "provider_timeout" }), "provider_failure");
  assert.equal(researchOutcome({ answer: { ...answer, warnings: ["semantic_search_unavailable"] } }), "provider_failure");
  assert.equal(researchOutcome({ answer: { ...answer, evidenceStatus: "conflicting" } }), "conflicting");
  assert.equal(researchOutcome({ answer: { ...answer, evidenceStatus: "insufficient" } }), "missing_evidence");
  assert.equal(researchOutcome({ answer: { ...answer, missingInformation: ["essential evidence"] } }), "incomplete");
  assert.equal(researchOutcome({ answer: { ...answer, sections: [{ ...answer.sections[0], evidenceIds: ["S99"] }] } }), "incomplete");
  assert.equal(researchOutcome({ answer: { ...answer, query: query + " Apakah ada izin?" } }), "incomplete");
  assert.equal(researchOutcome({ answer: { ...answer, citations: [{ ...evidence[0], current: false }] } }), "incomplete");
});

test("direct selection requires a complete applicable provision set", () => {
  const direct = (query: string, rows = paperwork) => {
    const search = { ...base, query, evidence: rows };
    return selectDirectEvidence(search, buildEvidence(search, 6500, 6));
  };
  for (const query of ["what basic documents i need to start exporting?", "Dokumen apa saja yang diperlukan untuk ekspor?"]) {
    assert.equal(direct(query)?.length, 2);
    assert.equal(direct(query, paperwork.slice(0, 1)), undefined);
    assert.equal(direct(query, [{ ...paperwork[0], usableForCurrentLaw: false }, paperwork[1]]), undefined);
    assert.equal(direct(query, [{ ...paperwork[0], text: paperwork[0].text.split("invoice;")[0] }, paperwork[1]]), undefined);
  }
  assert.equal(direct("Apa itu PEB?")?.[0].kind, "procedure");
  assert.equal(direct("Where do I file the export declaration?")?.[0].kind, "procedure");
  assert.equal(direct("Dokumen apa dalam Pasal 12 PMK 155/PMK.04/2022?")?.[0].kind, "documents");
  assert.equal(direct("Pasal 12 PMK 155/PMK.04/2022"), undefined);
  assert.equal(direct("Apa itu PEB dan kapan saya membutuhkannya?"), undefined);
  assert.equal(direct("How do I start exporting from Indonesia?"), undefined);
  assert.equal(direct("What documents do I need to export green coffee?"), undefined);
  assert.equal(direct("What documents are needed to export to Japan?"), undefined);
});

test("direct licensing is conditional and HS claims require an exact unqualified row", () => {
  const licensing = { ...paperwork[1], identifier: "Permendag 23 Tahun 2023",
    text: "Dalam hal Ekspor atas barang tertentu, Eksportir wajib memiliki Perizinan Berusaha di bidang Ekspor." };
  const general = { ...base, query: "Apakah semua produk membutuhkan izin ekspor?", evidence: [licensing] };
  assert.match(selectDirectEvidence(general, buildEvidence(general, 5000, 6))?.[0].takeaway ?? "", /barang tertentu/);
  const hs = "94036090";
  const assessed = { ...base.evidence[0], hsCodes: [hs], text: "Jenis produk: DOKUMEN V-LEGAL.", productEvidence: {
    code: hs, productCodes: ["940360"], qualified: false, original: "9403.60.90", edition: "BTKI 2022" as const,
    description: "Product fixture", requirement: "certification" as const, row: "1", conditions: "",
  } };
  const exact = { ...base, query: "Does HS 9403.60.90 require a V-Legal document?", evidence: [assessed] };
  assert.match(selectDirectEvidence(exact, buildEvidence(exact, 5000, 6, "en"))?.[0].takeaway ?? "", /specific tariff line/);
  const qualified = { ...exact, evidence: [{ ...assessed, productEvidence: { ...assessed.productEvidence, qualified: true } }] };
  assert.equal(selectDirectEvidence(qualified, buildEvidence(qualified, 5000, 6)), undefined);
  const otherHs = { ...exact, query: "Does HS 9403.60.10 require a V-Legal document?" };
  assert.equal(selectDirectEvidence(otherHs, buildEvidence(otherHs, 5000, 6)), undefined);
});

test("historical selection requires evidence of applicability on the requested date", () => {
  const search = { ...base, mode: "historical" as const, evidence: paperwork };
  const items = buildEvidence(search, 6000, 5).map((item) => ({
    ...item, current: false, legalStatus: "ACTIVE" as const, effectiveDate: "2025-01-01",
  }));
  const chosen = selectDirectEvidence(search, items);
  assert.ok(chosen);
  assert.equal(answerFromEvidence(search, items, chosen).evidenceStatus, "supported");
  for (const patch of [{ effectiveDate: null }, { effectiveDate: "2027-01-01" },
    { verifiedOn: "2027-01-01" }, { warnings: ["transitional_rules_require_review"] }]) {
    const uncertain = items.map((item) => ({ ...item, ...patch }));
    assert.equal(selectDirectEvidence(search, uncertain), undefined);
    assert.equal(answerFromEvidence(search, uncertain, chosen).evidenceStatus, "requires_verification");
  }
});

test("duty selection keeps a qualified companion line ahead of adjacent lines and generic paperwork", () => {
  const duty = (code: string, qualified = false) => ({
    ...base.evidence[0], text: "TARIF BEA KELUAR " + (qualified ? "ex " : "") + code,
    productEvidence: { requirement: "duties", qualified, code },
  } as Result["evidence"][number]);
  const search = { ...base, query: "What export duties apply to HS 151190?",
    evidence: [duty("15119036"), duty("15119037"), duty("15119036", true), ...paperwork] };
  const selected = buildEvidence(search, 6000, 2);
  const result = answerFromEvidence(search, selected);
  assert.equal(result.evidenceStatus, "partial");
  assert.ok(result.missingInformation.some((gap) => gap.includes("shipment date")));
  assert.deepEqual(selected.map((row) => row.productEvidence?.qualified), [false, true]);
  assert.ok(selected.every((row) => row.productEvidence?.code === "15119036"));
});

test("partial product paperwork labels the declaration as general and leaves the product gap open", () => {
  const search = { ...base, query: "What documents do I need for coffee?", evidence: paperwork };
  const items = buildEvidence(search, 6000, 5);
  const answer = answerFromEvidence(search, items);
  assert.equal(answer.evidenceStatus, "partial");
  assert.ok(answer.missingInformation.length);
  const step = answer.sections.find((s) => s.content?.startsWith("General customs"));
  assert.deepEqual(step?.evidenceIds, [items.find((r) => r.article === "2")?.id]);
  const uncertain = answerFromEvidence(search, items.map((r) => ({ ...r, current: false })));
  assert.ok(!uncertain.sections.some((s) => s.content?.startsWith("General customs")));
});

test("display grouping keeps narrower tariff qualifiers out of the provider prompt and flags overflow", async () => {
  const { dutyDisplay } = await import("./answer");
  const line = (code: string, qualified = false) => ({
    ...base.evidence[0], text: "TARIF BEA KELUAR " + (qualified ? "ex " : "") + code,
    productEvidence: { requirement: "duties", qualified, code, original: (qualified ? "ex " : "") + code,
      description: qualified ? "Special packaging" : "Example fraction" },
  } as Result["evidence"][number]);
  const search = { ...base, query: "Export duties for example fraction",
    evidence: [line("15119036"), line("15119036", true), line("15119037"), line("15119037")] };
  const prompt = buildEvidence(search, 6000, 1);
  const original = JSON.stringify(prompt);
  assert.equal(dutyDisplay(search, prompt, "en", 2)?.incomplete, true);
  const display = dutyDisplay(search, prompt, "en", 6)!;
  assert.equal(display.items.length, 3);
  const answer = answerFromEvidence(search, display.items);
  assert.equal(answer.evidenceStatus, "partial");
  assert.deepEqual(answer.sections[0].evidenceIds, ["S1", "S2", "S3"]);
  assert.match(answer.sections[0].content!, /ex 15119036/);
  assert.equal(JSON.stringify(prompt), original);
  search.evidence[1].usableForCurrentLaw = false;
  assert.equal(dutyDisplay(search, prompt, "en", 6), undefined);
});

test("customs guidance can explain two document functions but a list alone cannot", () => {
  const row = { ...base.evidence[0], binding: false, category: "guidance" as const,
    sourceUrls: ["https://kanwilaceh.beacukai.go.id/mandatory/invoice-packing-list.html"],
    text: "Invoice adalah dokumen komersial ... rincian transaksi ... harga barang dan syarat pembayaran. " +
      "Packing List adalah dokumen ... barang yang dikemas ... jumlah, berat, dan volume." };
  const query = "Apa perbedaan invoice dan packing list?";
  for (const include of [true, false]) {
    const search = { ...base, query, evidence: include ? [row, ...paperwork] : paperwork };
    const answer = answerFromEvidence(search, buildEvidence(search, 6000, 5, "id"), undefined, "evidence", "id");
    assert.equal(answer.evidenceStatus, "partial");
    assert.equal(answer.sections.some((s) => s.content?.includes("harga") && s.evidenceIds.includes("S1")), include);
  }
});

test("a direct response omits unrelated hits but retains exceptions and unresolved warnings", () => {
  const search = { ...base, query: "Where do I file the PEB?", evidence: [paperwork[1], base.evidence[0],
    { ...base.evidence[0], text: "Unrelated background." },
    { ...base.evidence[0], text: "Review date.", warnings: ["status_needs_reverification"] }] };
  const items = buildEvidence(search, 6000, 6);
  const selected = selectDirectEvidence(search, items);
  assert.ok(selected);
  const answer = answerFromEvidence(search, items, selected, "direct");
  assert.deepEqual(answer.citations.map((c) => c.id), ["S1", "S2", "S4"]);
});

test("comparison keeps the available declaration without inferring the other procedure", async () => {
  const { orient } = await import("./orientation");
  const { understandQuery } = await import("../hybrid/query");
  for (const query of ["PEB vs NPE", "NPE vs PEB"]) {
    const search = { ...base, query, evidence: [paperwork[1]] };
    const answer = answerFromEvidence(search, buildEvidence(search, 5000, 1));
    orient(answer, understandQuery(query), false, false);
    assert.equal(answer.evidenceStatus, "partial");
    assert.match(answer.sections[0].title, /PEB/);
    assert.match(answer.missingInformation.join(" "), /NPE/);
    assert.deepEqual(answer.sections[0].evidenceIds, ["S1"]);
    const conflict = { ...search, evidence: [{ ...paperwork[1], warnings: ["conflicting_official_metadata"] }] };
    const blocked = answerFromEvidence(conflict, buildEvidence(conflict, 5000, 1));
    orient(blocked, understandQuery(query), false, false);
    assert.equal(blocked.evidenceStatus, "conflicting");
    assert.ok(!blocked.sections.some(section => section.content));
  }
});
