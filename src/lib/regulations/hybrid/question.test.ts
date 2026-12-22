import assert from "node:assert/strict";
import test from "node:test";
import { askInput, researchInput, understandQuery } from "./query";
import { prepareQuestion, questionRequirements } from "./question";

const documents = { query: "What basic documents do I need to start exporting?" };
const coffee = { query: "What documents do I need to export green coffee to Japan?", productHs: "090111" };

test("informal Indonesian preserves negations while ordinary identifiers bypass rewriting", () => {
  const starter = prepareQuestion(askInput.parse({ query: "Gimana sih cara mulai export?" }));
  assert.equal(starter.answerLanguage, "id");
  assert.equal(understandQuery(starter.effective.query).generalExport, "procedure");
  assert.equal(starter.interpret, false);
  assert.match(prepareQuestion(askInput.parse({ query: "Gimana kalau nggak punya dokumen ekspor?" })).effective.query, /tidak punya/);
  for (const query of ["PMK 155/PMK.04/2022 Pasal 12", "HS 0901.11", "Apa itu PEB?", "aturan ekspor per tanggal 2023-10-17"]) {
    assert.equal(prepareQuestion(askInput.parse({ query })).interpret, false);
  }
  const explicit = prepareQuestion(askInput.parse({ query: "What is the PEB? Please answer in Indonesian." }));
  assert.equal(explicit.answerLanguage, "id");
  assert.equal(understandQuery(explicit.effective.query).procedure, "PEB");
});

test("references use only the bounded prior question and preserve the current language", () => {
  const query = "Is that mandatory?";
  const missing = prepareQuestion(askInput.parse({ query }));
  assert.equal(missing.clarify, "reference");
  const mandatory = prepareQuestion(askInput.parse({ query, previous: documents }));
  assert.equal(mandatory.clarify, null);
  assert.equal(mandatory.original, query);
  assert.match(mandatory.effective.query, /dokumen pelengkap pabean/);
  assert.equal(mandatory.contextualDocuments, true);
  assert.equal(mandatory.answerLanguage, "en");
  assert.equal(prepareQuestion(askInput.parse({ query, previous: { query: "bagaimana cara mulai ekspor?" } })).contextualDocuments, true);
  const validity = prepareQuestion(askInput.parse({ query: "Apakah dokumen itu masih berlaku?", previous: documents }));
  assert.equal(validity.answerLanguage, "id");
  assert.equal(validity.contextualTopic, "validity");
  const fee = prepareQuestion(askInput.parse({ query: "How much does it cost?", previous: documents }));
  assert.equal(fee.contextualTopic, "cost");
  assert.doesNotMatch(fee.effective.query, /bea keluar/);
  assert.equal(prepareQuestion(askInput.parse({ query: "Where can I get those documents?" })).clarify, "reference");
});

test("current product, destination and date changes override prior context", () => {
  const destination = prepareQuestion(askInput.parse({ query: "Does that apply to Australia too?", previous: coffee }));
  assert.equal(understandQuery(destination.effective.query).destination, "australia");
  assert.equal(destination.effective.productHs, "090111");
  assert.doesNotMatch(destination.effective.query, /japan/i);
  const switched = prepareQuestion(askInput.parse({ query: "What if I export cocoa powder instead?", previous: coffee, productHs: "090111" }));
  assert.equal(switched.effective.productHs, "180500");
  assert.doesNotMatch(switched.effective.query, /coffee/i);
  assert.match(switched.effective.query, /dokumen/);
  assert.equal(prepareQuestion(askInput.parse({ query: "What if I export cocoa instead?", previous: coffee })).clarify, "product");
  const historical = { ...documents, asOf: "2024-10-31" };
  assert.equal(prepareQuestion(askInput.parse({ query: "Is that mandatory?", previous: historical })).effective.asOf, historical.asOf);
  assert.equal(prepareQuestion(askInput.parse({ query: "Does that apply today?", previous: historical })).effective.asOf, undefined);
});

test("compound intent recognition keeps authorization and retrieval controls out of client context", () => {
  assert.deepEqual(questionRequirements("What documents, permits and taxes do I need to export coffee to Australia?"),
    ["documents", "licensing", "duties"]);
  for (const field of ["namespace", "topK", "hints", "documentId", "jurisdiction"]) {
    assert.equal(askInput.safeParse({ query: "What documents are needed?", previous: { ...documents, [field]: "x" } }).success, false);
  }
  assert.equal(researchInput.safeParse({ ...documents, previous: documents }).success, false);
});

test("beginner aliases keep separate procedures, qualifications and direction", () => {
  for (const [name, alias] of [
    ["P.E.B.", "Pemberitahuan Ekspor Barang"], ["PEB", "export declaration"],
    ["N P E", "Nota Pelayanan Ekspor"], ["S.K.A.", "Certificate of Origin"],
    ["SKA", "Surat Keterangan Asal"], ["bea cukai", "customs"], ["LARTAS", "larangan dan pembatasan"],
  ]) assert.equal(understandQuery(name).normalized, understandQuery(alias).normalized);
  assert.equal(understandQuery("Apa itu NPE?").procedure, "NPE");
  assert.equal(understandQuery("Lartas ekspor").intent, "export_restrictions");
  assert.equal(understandQuery("Export documents untuk pemula").generalExport, "documents");
  assert.equal(understandQuery("Dokumen ekspor tidak wajib kecuali untuk kopi").generalExport, null);
  const parsed = understandQuery("Persyaratan impor di Jepang, kecuali kopi HS 0901.11 per tanggal 2023-10-17");
  assert.equal(parsed.foreignImportOnly, true);
  assert.equal(parsed.hsCode, "090111");
  assert.equal(parsed.destination, "jepang");
  assert.equal(parsed.asOf, "2023-10-17");
  assert.match(parsed.normalized, /kecuali kopi/);
  assert.equal(prepareQuestion(askInput.parse({ query: "Apa itu NPE?", previous: documents })).contextualTopic, null);
});

test("an export declaration and a foreign import clause keep their distinct scopes", () => {
  const mixed = understandQuery("Export declaration and import requirements in Japan");
  assert.equal(mixed.importRules, true);
  assert.equal(mixed.foreignImportOnly, false);
  assert.equal(mixed.procedure, "PEB");
  assert.equal(understandQuery("Export declaration").language, "en");
});

test("a shipment conversation keeps the destination and state without assuming a coffee tariff line", () => {
  let previous = { query: "Saya mau ekspor kopi." };
  for (const query of ["Ke Jepang.", "Dokumen apa saja yang saya butuhkan?",
    "Kalau kopinya belum disangrai bagaimana?", "Apakah perlu izin tambahan?", "Kalau diganti menjadi kakao bagaimana?"]) {
    const result = prepareQuestion(askInput.parse({ query, previous }));
    const parsed = understandQuery(result.effective.query);
    assert.equal(parsed.destination, "jepang", query);
    assert.equal(result.interpret, false);
    assert.equal(result.effective.productHs, undefined);
    if (query.includes("kakao")) {
      assert.equal(result.clarify, "product");
      assert.doesNotMatch(parsed.normalized, /kopi|disangrai/);
    } else {
      assert.equal(result.clarify, null);
      assert.equal(parsed.commodity, "kopi");
      if (query.includes("izin")) {
        assert.match(parsed.normalized, /belum disangrai/);
        assert.doesNotMatch(parsed.normalized, /dokumen/);
      }
    }
    previous = { query: result.effective.query };
  }
});

test("national HS and shipment date survive short requests but corrections retire obsolete facts", () => {
  const previous = { query: "Green coffee HS 0901.11.30 to Japan shipment date 2026-10-12" };
  const move = prepareQuestion(askInput.parse({ query: "To Australia.", previous }));
  assert.equal(move.effective.hsCode, "09011130");
  assert.equal(move.effective.asOf, undefined);
  assert.doesNotMatch(move.effective.query, /japan/i);
  const docs = prepareQuestion(askInput.parse({ query: "What documents do I need?", previous: { query: move.effective.query } }));
  assert.match(docs.effective.query, /09011130.*australia.*2026-10-12/i);
  const change = prepareQuestion(askInput.parse({ query: "Actually, cocoa powder instead.", previous }));
  assert.equal(change.effective.productHs, "180500");
  assert.doesNotMatch(change.effective.query, /coffee|090111/i);
  const topic = prepareQuestion(askInput.parse({ query: "Pasal 12 PMK 155/PMK.04/2022", previous }));
  assert.doesNotMatch(topic.effective.query, /japan|coffee|090111/i);
});

test("a clarification response restores the shipment without copying the prior commodity", () => {
  const previous = { query: "izin ekspor kakao ke Jepang tanggal pengiriman 2026-12-01" };
  const refined = prepareQuestion(askInput.parse({ query: "Bubuk kakao.", previous }));
  assert.equal(refined.effective.productHs, "180500");
  assert.match(refined.effective.query, /perizinan.*jepang.*2026-12-01/i);
  const correction = prepareQuestion(askInput.parse({ query: "Shipment date 2026-12-14", previous: {
    query: refined.effective.query, productHs: refined.effective.productHs,
  } }));
  assert.doesNotMatch(correction.effective.query, /2026-12-01/);
  assert.equal(correction.effective.productHs, "180500");
});

test("short passive requests retain a shipment and switching products drops obsolete product details", () => {
  const documents = prepareQuestion(askInput.parse({ query: "Dokumen apa saja yang dibutuhkan?",
    previous: { query: "Ekspor kopi ke Jepang" } }));
  assert.match(documents.effective.query, /kopi.*jepang/i);
  const change = prepareQuestion(askInput.parse({ query: "Kalau saya ganti menjadi kakao?",
    productHs: "090111", previous: { productHs: "090111", query: "izin ekspor kopi belum disangrai ke Jepang" } }));
  assert.equal(change.clarify, "product");
  assert.equal(change.effective.productHs, undefined);
  assert.match(change.effective.query, /jepang/i);
  assert.doesNotMatch(change.effective.query, /kopi|090111|disangrai/i);
});

test("personal experience, ordered entities and costs are separate from legal history", () => {
  for (const query of ["Saya belum pernah melakukan ekspor sebelumnya.", "Gmn caranya mulai export utk pemula?",
    "How can I prepare before exporting?", "Saya ingin menjual barang ke luar negeri"]) {
    const q = understandQuery(prepareQuestion(askInput.parse({ query })).effective.query);
    assert.equal(q.historical, false);
    assert.equal(q.generalExport, "procedure", query);
  }
  assert.equal(understandQuery("Apa aturan ekspor sebelumnya?").historical, true);
  assert.deepEqual(understandQuery("N.P.E. vs PEB dan SKA").procedures, ["NPE", "PEB", "SKA"]);
  assert.deepEqual(understandQuery("Certificate of Origin and export declaration").requested, ["SKA", "PEB"]);
  assert.deepEqual(understandQuery("Packing list dan invoice").requested, ["packing", "invoice"]);
  assert.deepEqual(understandQuery("PEB dan dokumen pelengkap pabean").requested, ["PEB", "checklist"]);
  const fees = understandQuery("Biaya ekspor kopi berapa dan berapa hari?");
  assert.ok(fees.cost && fees.timing && !fees.generalExport);
});

test("follow-ups carry quantities and correct the commodity without reusing its HS code", () => {
  const previous = { query: "Dokumen dan perizinan ekspor kopi 500 kg belum disangrai ke Jepang", productHs: "090111" };
  const follow = prepareQuestion(askInput.parse({ previous, query: "Dokumen apa saja?" }));
  assert.match(follow.effective.query, /500 kg/);
  const change = prepareQuestion(askInput.parse({ previous, query: "Saya ganti produknya menjadi bubuk kakao" }));
  assert.match(change.effective.query, /dokumen dan perizinan.*jepang/i);
  assert.doesNotMatch(change.effective.query, /kopi|disangrai|090111/i);
  assert.equal(change.effective.productHs, "180500");
});
