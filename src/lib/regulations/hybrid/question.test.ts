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
