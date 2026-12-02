import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "cheerio";
import { bpk } from "./adapters/bpk";
import { beacukai } from "./adapters/beacukai";
import { kemendag } from "./adapters/kemendag";
import { approvedUrl, isRelevant } from "./filters";

test("normalizes official links and preserves only classified crawler routes", () => {
  const base = bpk.seeds[0];
  assert.equal(approvedUrl(bpk, "?p=2&keywords=Ekspor&utm_source=ignore#x", base)?.href,
    "https://peraturan.bpk.go.id/Search?keywords=Ekspor&p=2");
  for (const unsafe of [
    "http://peraturan.bpk.go.id/Search", "https://peraturan.bpk.go.id:444/Search",
    "https://peraturan.bpk.go.id.other.test/Search", "https://127.0.0.1/Search",
    "https://peraturan.bpk.go.id@other.test/Search", "https://peraturan.bpk.go.id/Admin/",
    "//peraturan.bpk.go.id/%2fDetails/1", "mailto:example@example.org", "javascript:void(0)",
    "/neither-listing-nor-detail", "/Download/247836/155_PMK.04_2022.pdf",
  ]) assert.equal(approvedUrl(bpk, unsafe, base), undefined, unsafe);
  assert.ok(approvedUrl(beacukai, "https://onewebfile.beacukai.go.id/cdn/download/file/68635d70846e515ab1562f90", undefined, "pdf"));
  assert.ok(approvedUrl(kemendag, "/peraturan/download/3312/2", kemendag.seeds[0], "pdf"));
});

test("BPK search keeps relevant detail cards and follows the immediate pagination link", () => {
  const url = new URL("https://peraturan.bpk.go.id/Search?keywords=Ekspor");
  const $ = load(`
    <div class="pagination">
      <a href="?p=2&keywords=Ekspor">2</a>
      <a href="?p=7&keywords=Ekspor">Next</a>
      <a href="?p=2&keywords=Impor">Different search</a>
    </div>
    <div class="fs-2 fw-bold"><a href="/Details/46201/uu-no-10-tahun-1995">Kepabeanan</a></div>
    <div class="fs-2 fw-bold"><a href="/Details/123/perda">Perda tentang Ekspor</a></div>
    <div class="fs-2 fw-bold"><a href="/Details/456/other">Hari libur</a></div>`);
  assert.deepEqual(bpk.inspect($, url, "SEARCH_RESULTS").links.map((link) => link.href),
    ["?p=2&keywords=Ekspor", "/Details/46201/uu-no-10-tahun-1995"]);
  assert.equal(isRelevant({ title: "Buku peringatan" }, true), true);
});

test("BPK detail parses legal dates and official amendment links", () => {
  const fields = [["Judul", "Kebijakan dan Pengaturan Ekspor"], ["Tahun", "2023"], ["Nomor", "23"],
    ["T.E.U.", "Indonesia, Kementerian Perdagangan"], ["Bentuk", "Peraturan Menteri Perdagangan"],
    ["Tanggal Berlaku", "02 Januari 2023"], ["Status", "Berlaku"]];
  const $ = load(fields.map(([key, value]) => `<div class="row"><div class="col-lg-3 fw-bold">${key}</div><div class="col-lg-9">${value}</div></div>`).join("") + `
    <a class="download-file" href="/Download/1/example.pdf">PDF</a>
    <div class="card-body"><h4>STATUS PERATURAN</h4><div><div class="fw-semibold bg-light-primary">Diubah dengan :</div></div>
      <div><ul><li><a href="/Details/351304/permendag-no-12-tahun-2026">Permendag 12/2026</a></li></ul></div></div>`);
  const found = bpk.inspect($, new URL(bpk.seeds[2]), "REGULATION_DETAIL");
  assert.equal(found.document?.type, "Permendag");
  assert.equal(found.document?.effectiveOn, "2023-01-02");
  assert.equal(found.document?.relationships[0]?.type, "amended_by");
  assert.equal(found.links[0]?.kind, "RELATED_REGULATION");
});

test("Kemendag indexed structure and Bea Cukai FAQ can be parsed without browser execution", () => {
  const kemendagDoc = kemendag.inspect(load(`<table><tr><td>Judul</td><td>Kebijakan dan Pengaturan Ekspor</td></tr>
    <tr><td>Tanggal Penetapan / Pengundangan</td><td>6 March 2025 / 10 March 2025</td></tr></table>
    <a href="/peraturan/download/3312/2">PDF</a>`), new URL(kemendag.seeds[1]), "REGULATION_DETAIL").document;
  assert.equal(kemendagDoc?.promulgatedOn, "2025-03-10");
  assert.deepEqual(kemendagDoc?.pdfLinks, ["/peraturan/download/3312/2"]);
  const faq = beacukai.inspect(load(`<title>FAQ Ekspor</title><section><div id="accordionRental"><div class="accordion-item">
    <h5 class="accordion-header"><button>Bagaimana menyampaikan PEB?</button></h5><div class="accordion-body">Lihat prosedur DJBC.</div>
    </div></div></section>`),
    new URL(beacukai.seeds[2]), "GUIDANCE_PAGE").document;
  assert.equal(faq?.category, "faq");
  assert.equal(faq?.guidanceContent?.faq[0]?.question, "Bagaimana menyampaikan PEB?");
});
