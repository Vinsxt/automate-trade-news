import assert from "node:assert/strict";
import test from "node:test";
import { fuseRanks, hybridSearch } from "./engine";
import { searchInput, supportsQuery, understandQuery } from "./query";
import { parseTariffLabel } from "../documents/product-evidence";
import { inferProduct, productAliases, productTopics } from "../products";
import { PRODUCTS } from "../../trade/cohort";

test("accepts informal PEB phrasing and rejects unrelated company and export provisions", () => {
  const obligation = "Barang yang akan diekspor wajib diberitahukan menggunakan Pemberitahuan Pabean Ekspor.";
  assert.ok(supportsQuery(understandQuery("Apa itu PEB dan bagaimana prosesnya?"), obligation));
  assert.ok(supportsQuery(understandQuery("Apa itu PEB dan kapan saya membutuhkannya?"), obligation));
  assert.equal(supportsQuery(understandQuery("Apakah ekspor batu bulan wajib PEB?"), obligation), false);
  assert.equal(supportsQuery(understandQuery("Apakah saya perlu memiliki perusahaan untuk ekspor?"),
    "Perusahaan di Kawasan Ekonomi Khusus wajib memasang papan nama."), false);
  assert.equal(understandQuery("What are the import rules in Japan for green coffee?").foreignImportOnly, true);
  assert.equal(understandQuery("What are the import rules in Japan and export rules in Indonesia?").foreignImportOnly, false);
});

test("foreign import-only questions abstain before calling the domestic corpus", async () => {
  const input = searchInput.parse({ query: "What are the import rules in Japan for green coffee?", productHs: "090111" });
  const db = {} as Parameters<typeof hybridSearch>[1];
  const result = await hybridSearch(input, db, { index: "unused", namespace: "unused",
    semantic: async () => assert.fail("foreign-only queries must not generate query embeddings") });
  assert.equal(result.retrieval, "skipped");
  assert.equal(result.status, "insufficient_evidence");
  assert.deepEqual(result.evidence, []);
});

test("normalizes equivalent regulation references and preserves HS leading zeros", () => {
  for (const query of ["Permendag 23/2023", "Permendag No. 23 Tahun 2023", "Peraturan Menteri Perdagangan Nomor 23 Tahun 2023"]) {
    assert.equal(understandQuery(query).law, "permendag:23:2023");
  }
  assert.equal(understandQuery("Pasal 5 Permendag 23/2023").article, "5");
  const hs = understandQuery("HS 0901.11");
  assert.equal(hs.hsCode, "090111");
  assert.equal(hs.hsRaw, "0901.11");
  assert.equal(understandQuery("Apakah ekspor produk kayu membutuhkan izin?").hsCode, null);
});

test("handles historical dates, English concepts and bounded request parameters", () => {
  const question = understandQuery("What are Indonesia's export licensing requirements?");
  assert.equal(question.language, "en");
  assert.ok(question.terms.includes("perizinan"));
  assert.equal(understandQuery("Pasal 5 per tanggal 2024-02-29").asOf, "2024-02-29");
  assert.equal(understandQuery("Pasal 5 per tanggal 2023-02-29").asOf, null);
  assert.equal(searchInput.safeParse({ query: "testing", topK: 10000 }).success, false);
  assert.equal(searchInput.safeParse({ query: "testing", filters: { source: "other" } }).success, false);
});

test("preserves national tariff subdivisions and distinguishes incomplete and qualified entries", () => {
  assert.equal(understandQuery("HS 1511.90.36").hsCode, "15119036");
  assert.equal(understandQuery("HS 0901.11.xx").hsCode, null);
  assert.equal(understandQuery("HS 0901.11.xx").hsRaw, "0901.11.xx");
  assert.equal(searchInput.parse({ query: "Permit?", hsCode: "0901.11.10" }).hsCode, "09011110");
  assert.equal(searchInput.safeParse({ query: "Permit?", hsCode: "0901.11.xx" }).success, false);
  assert.deepEqual(parseTariffLabel("ex. 1511.90.36"), { original: "ex. 1511.90.36", code: "15119036", qualified: true, pattern: false });
});

test("includes exact and dotted discovery topics for all trade products without inferring a product from an industry", () => {
  const codes = Object.keys(PRODUCTS);
  const topics = productTopics(codes).slice(0, 48);
  assert.equal(codes.length, 12);
  assert.deepEqual(Object.keys(productAliases).sort(), codes.sort());
  for (const code of codes) {
    assert.ok(topics.includes(code));
    assert.ok(topics.includes(code.slice(0, 4) + "." + code.slice(4)));
  }
  assert.equal(inferProduct("What documents apply to green coffee?"), "090111");
  assert.equal(inferProduct("Does cocoa powder require an export permit?"), "180500");
  assert.equal(inferProduct("Ekspor dari industri alas kaki"), undefined);
  assert.equal(understandQuery("Peraturan apa yang mengubah ketentuan ekspor biji kopi?").intent, "regulatory_changes");
});

test("RRF fuses ranks without counting a duplicate twice in either channel", () => {
  const score = fuseRanks([["a", "a", "b"], ["b", "c"]], 60);
  assert.equal(score.get("a"), 1 / 61);
  assert.equal(score.get("b"), 1 / 62 + 1 / 61);
  assert.equal(score.size, 3);
});

test("retrieval requires independent excerpt support and accepts synonymous semantic matches", () => {
  const supports = (question: string, excerpt: string) => supportsQuery(understandQuery(question), excerpt);
  assert.equal(supports("Berapa luas permukaan planet Mars?", "Daerah Indonesia sangat luas dan merupakan negara kepulauan."), false);
  assert.equal(supports("Apakah eksportir harus mendaftar untuk mengekspor batu bulan ke Mars?", "Eksportir mendaftar kepada Pejabat Bea dan Cukai."), false);
  assert.equal(supports("Apa syarat bea keluar untuk ekspor kristal dari planet Jupiter?", "Pengecualian Bea Keluar atas barang ekspor."), false);
  assert.equal(supports("Apa dokumen pelengkap pabean untuk PEB?", "Pemberitahuan Ekspor Barang wajib dilengkapi dokumen pelengkap pabean."), true);
  assert.equal(supports("Apa syarat umum dan tata laksana ekspor barang Indonesia?", "Eksportir menyampaikan Pemberitahuan Pabean Ekspor."), true);
  assert.equal(supports("Export declaration", "Eksportir menyampaikan Pemberitahuan Pabean Ekspor."), true);
  assert.equal(supports("Persetujuan Ekspor", "Pejabat Penerbit SKA menyetujui Surat Keterangan Asal."), false);
});

test("recognizes bilingual export overviews without treating a new topic as filler", () => {
  for (const question of [
    "what basic documents i need to start exporting?",
    "Dokumen apa saja yang diperlukan untuk ekspor?",
    "What paperwork is required for exports?",
  ]) assert.equal(understandQuery(question).generalExport, "documents");
  for (const question of ["How do I start exporting from Indonesia?", "Bagaimana cara mulai ekspor untuk pemula?"]) {
    assert.equal(understandQuery(question).generalExport, "procedure");
  }
  for (const question of ["What permits do I need to export?", "Apakah semua produk membutuhkan izin ekspor?"]) {
    assert.equal(understandQuery(question).generalExport, "licensing");
  }
  for (const question of [
    "What documents do I need to export uranium?",
    "Where can I obtain those documents?",
    "What documents do I need to export green coffee?",
    "What permits do I need for exports to Japan?",
    "What documents do I need for HS 0901.11.xx export?",
  ]) assert.equal(understandQuery(question).generalExport, null);
  assert.equal(understandQuery("Which requirements depend on my product?").generalExport, "licensing");
});
