import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "cheerio";
import { ditjenPp } from "./adapters/ditjen-pp";
import { registryCandidate } from "./registry-review";
import { runRegulations, parseRegulationArgs } from "./operator";

const search = new URL("https://peraturan.go.id/cariglobal?PeraturanSearch%5Bidglobal%5D=Ekspor");
const detail = new URL("https://peraturan.go.id/id/permendag-no-23-tahun-2023");
const pdf = "https://peraturan.go.id/files/permendag-no-23-tahun-2023.pdf";
const table = (title: string) => load(`<section id="description"><h1>${title}</h1><table>
<tr><th>Pemrakarsa</th><td>Kementerian Perdagangan</td></tr>
<tr><th>Jenis/Bentuk Peraturan</th><td>Peraturan Menteri</td></tr>
<tr><th>Nomor</th><td>23</td></tr><tr><th>Tahun</th><td>2023</td></tr>
<tr><th>Ditetapkan Tanggal</th><td>10 Juli 2023</td></tr>
<tr><th>Tanggal Pengundangan</th><td>10 Juli 2023</td></tr>
<tr><th>Nomor Pengundangan</th><td>527</td></tr>
<tr><th>Status</th><td>Berlaku</td></tr>
<tr><th>Dokumen Peraturan</th><td><a href="${pdf}">PDF</a></td></tr>
</table></section><section id="reviews"><div class="card">
<div class="card-header">Hubungan Antar Peraturan</div>
<div class="card-body"><b>Mencabut :</b><ul><li><a href="/id/permendag-no-19-tahun-2021">Permendag 19/2021</a></li></ul>
<b>Dicabut Oleh :</b><ul><li>Permendag 12/2026</li></ul></div>
</div></section>`);

test("Ditjen PP follows same-query pagination and filters unrelated results", () => {
  const $ = load(`<ul class="pagination"><li class="next">
<a href="/cariglobal?PeraturanSearch%5Bidglobal%5D=Ekspor&page=2">2</a></li></ul>
<div class="strip"><a title="lihat detail" href="${detail}">Kebijakan dan Pengaturan Ekspor</a></div>
<div class="strip"><a title="lihat detail" href="/id/perda-no-2-tahun-2025">Peraturan Daerah tentang Ekspor</a></div>
<div class="strip"><a title="lihat detail" href="/id/a">Perubahan gaji pegawai</a></div>`);
  assert.deepEqual(ditjenPp.inspect($, search, "SEARCH_RESULTS").links.map((x) => x.kind), ["SEARCH_RESULTS", "REGULATION_DETAIL"]);
  assert.equal(ditjenPp.classify(new URL(search.href + "&page=3")), undefined);
});

test("Ditjen PP preserves raw legal evidence and quarantines a draft title", () => {
  const clean = ditjenPp.inspect(table("Peraturan Menteri Perdagangan Nomor 23 Tahun 2023 tentang Kebijakan dan Pengaturan Ekspor"), detail, "REGULATION_DETAIL");
  const doc = clean.document!;
  assert.equal(doc.type, "Permendag");
  assert.equal(doc.promulgatedOn, "2023-07-10");
  assert.equal(doc.effectiveOn, undefined);
  assert.deepEqual(doc.pdfLinks, [pdf]);
  assert.equal(doc.relationships[0].type, "revokes");
  assert.equal(doc.relationships[1].href, undefined);
  assert.equal(registryCandidate(doc, [pdf]).status, "metadata_checked");
  assert.equal(registryCandidate({ ...doc, title: doc.title + " Rancangan Peraturan" }, [pdf]).status, "quarantined");
});

test("Ditjen PP refuses a write without a reviewed batch even with source approval", async () => {
  const events: Record<string, unknown>[] = [];
  assert.equal(await runRegulations(parseRegulationArgs(["--source=ditjen_pp"]),
    (event) => events.push(event), { approvedSources: "ditjen_pp" }), false);
  assert.equal(events[0].code, "registry_review_required");
});
