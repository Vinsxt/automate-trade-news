import assert from "node:assert/strict";
import test from "node:test";
import { fuseRanks } from "./engine";
import { searchInput, supportsQuery, understandQuery } from "./query";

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
