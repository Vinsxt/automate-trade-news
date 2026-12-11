import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "cheerio";
import { ditjenPp, registryTopics } from "./adapters/ditjen-pp";
import { registryCandidate, verifyRegistryPdfHeading } from "./registry-review";
import { legislation } from "./adapters/common";
import { isRelevant } from "./filters";
import { runRegulations, parseRegulationArgs } from "./operator";
import type { createRegulationClient } from "../repository";

const search = new URL("https://peraturan.go.id/cariglobal?PeraturanSearch%5Bidglobal%5D=Ekspor");
const detail = new URL("https://peraturan.go.id/id/permendag-no-23-tahun-2023");
const pdf = "https://peraturan.go.id/files/permendag-no-23-tahun-2023.pdf";

test("exact Ditjen PP instrument selection stays in the operator and admits origin titles", () => {
  const flags = ["--source=ditjen_pp", "--development", "--registry-permendag=63/2020"];
  assert.equal(parseRegulationArgs(flags)["registry-permendag"], "63/2020");
  assert.throws(() => parseRegulationArgs(flags.filter((flag) => flag !== "--development")));
  assert.throws(() => parseRegulationArgs([...flags, "--topic=Ekspor"]));
  assert.throws(() => parseRegulationArgs([...flags.slice(0, 2), "--registry-permendag=https://peraturan.go.id"]));
  assert.equal(isRelevant({ title: "Ketentuan Penerbitan Dokumen Keterangan Asal" }), true);
});

test("quarantine discovery accepts export commodity rules and verifies the agency instrument", () => {
  const form = "Peraturan Badan Karantina Indonesia Republik Indonesia";
  const subject = "Perubahan Atas Peraturan Badan Karantina Indonesia Nomor 1 Tahun 2024 Tentang Jenis Komoditas Wajib Periksa Karantina Hewan, Ikan, dan Tumbuhan";
  const document = legislation({ judul: `${form} Nomor 5 Tahun 2025 Tentang ${subject}`, bentuk: form,
    nomor: "5", tahun: "2025", "t.e.u.": "Badan Karantina Indonesia" }, [], [])!;
  assert.deepEqual(registryTopics(subject), ["quarantine"]);
  assert.deepEqual(registryTopics("Tata Naskah Dinas di Lingkungan Badan Karantina Indonesia"), []);
  assert.equal(ditjenPp.candidateKey?.(document), "badan karantina indonesia:perbarantin:5:2025");
  assert.doesNotThrow(() => verifyRegistryPdfHeading("PERATURAN BADAN KARANTINA INDONESIA NOMOR 5 TAHUN 2025 TENTANG", document));
  assert.throws(() => verifyRegistryPdfHeading("PERATURAN BADAN KARANTINA INDONESIA NOMOR 1 TAHUN 2024 TENTANG", document));
});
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
<b>Dicabut Oleh :</b><ul><li>Permendag 12/2026</li></ul>
<b>Dasar Hukum :</b><ul><li><a href="/id/uu-no-10-tahun-1995">Undang-Undang Nomor 10 Tahun 1995</a></li>
<li><a href="/id/uud-1945">Undang-Undang Dasar 1945</a></li></ul></div>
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
  assert.equal(doc.relationships.length, 4);
  assert.deepEqual(clean.links.map(({ href }) => new URL(href).pathname), ["/id/permendag-no-19-tahun-2021", "/id/uu-no-10-tahun-1995"]);
  assert.equal(registryCandidate(doc, [pdf]).status, "metadata_checked");
  assert.equal(registryCandidate(doc, ["https://peraturan.go.id/files/%64raft-23.pdf"]).status, "quarantined");
  assert.equal(registryCandidate({ ...doc, legalStatus: "Berlaku / Dicabut" }, [pdf]).status, "quarantined");
  assert.equal(registryCandidate({ ...doc, title: doc.title + " Rancangan Peraturan" }, [pdf]).status, "quarantined");
});

test("Ditjen PP production writes remain disabled even with crawler approval", async () => {
  const events: Record<string, unknown>[] = [];
  assert.equal(await runRegulations(parseRegulationArgs(["--source=ditjen_pp"]),
    (event) => events.push(event), { approvedSources: "ditjen_pp" }), false);
  assert.equal(events[0].code, "registry_production_disabled");
});

test("explicit Ditjen PP development checks the shared project source without requiring its production flag", async () => {
  const events: Record<string, unknown>[] = [];
  const db = {
    from(table: string) {
      assert.equal(table, "regulation_sources");
      return { select: () => ({ eq: async (field: string, value: string) => {
        assert.deepEqual([field, value], ["id", "ditjen_pp"]);
        return { data: [], error: null };
      } }) };
    },
  } as unknown as ReturnType<typeof createRegulationClient>;
  assert.equal(await runRegulations(parseRegulationArgs(["--source=ditjen_pp", "--development"]),
    (event) => events.push(event), { db, approvedSources: "" }), false);
  assert.equal(events[0].code, "registry_source_missing");
});

test("original legal heading rejects abstracts and mismatched identities", async () => {
  const { verifyRegistryPdfHeading } = await import("./registry-review");
  const document = ditjenPp.inspect(table("Peraturan Menteri Perdagangan Nomor 23 Tahun 2023 tentang Kebijakan dan Pengaturan Ekspor"),
    detail, "REGULATION_DETAIL").document!;
  assert.doesNotThrow(() => verifyRegistryPdfHeading("PERATURAN MENTERI PERDAGANGAN REPUBLIK INDONESIA NOMOR 23 TAHUN 2023 TENTANG KEBIJAKAN EKSPOR", document));
  assert.throws(() => verifyRegistryPdfHeading("ABSTRAK PERATURAN PERATURAN MENTERI PERDAGANGAN NOMOR 23 TAHUN 2023", document), /registry_pdf_identity_uncertain/);
  assert.throws(() => verifyRegistryPdfHeading("PERATURAN MENTERI PERDAGANGAN NOMOR 22 TAHUN 2023 TENTANG EKSPOR", document), /registry_pdf_identity_uncertain/);
});

test("development requires Ditjen PP writes, exclusive downloads and crawl delay", () => {
  assert.doesNotThrow(() => parseRegulationArgs(["--source=ditjen_pp", "--development"]));
  for (const args of [["--source=bpk"], ["--source=ditjen_pp", "--dry-run"], ["--source=ditjen_pp", "--download-concurrency=2"],
    ["--source=ditjen_pp", "--delay-ms=2000"]]) {
    assert.throws(() => parseRegulationArgs(["--development", ...args]));
  }
});
