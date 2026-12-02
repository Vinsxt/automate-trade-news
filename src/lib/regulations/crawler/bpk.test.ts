import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { load } from "cheerio";
import { bpk } from "./adapters/bpk";
import { approvedUrl } from "./filters";

const fixture = (file: string) => readFileSync(new URL(`./fixtures/${file}`, import.meta.url), "utf8");
const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

test("official BPK result captures discover at least twenty distinct regulation detail candidates", (context) => {
  const batches: { url: string; pagination?: string; articles: [string, string, string, string][] }[] =
    JSON.parse(fixture("bpk-search.json"));
  const candidates = new Set<string>();
  for (const { url, articles, pagination } of batches) {
    const $ = load("");
    for (const [href, title, form, subject] of articles) {
      $("body").append(`<div class="card-body"><div class="fw-semibold"><a href="${escape(href)}">${escape(form)}</a></div>
        <div class="fs-2 fw-bold"><a href="${escape(href)}">${escape(title)}</a></div>
        <span class="badge badge-light-primary">${escape(subject)}</span></div>`);
    }
    if (pagination) $("body").append(`<div class="pagination"><a href="${escape(pagination)}">2</a></div>`);
    const links = bpk.inspect($, new URL(url), "SEARCH_RESULTS").links;
    if (pagination) assert.ok(links.some((link) => link.kind === "SEARCH_RESULTS" && link.href === pagination));
    for (const link of links.filter((link) => link.kind === "REGULATION_DETAIL")) {
      const canonical = approvedUrl(bpk, link.href, url);
      assert.ok(canonical);
      candidates.add(canonical.pathname.split("/")[2]);
    }
  }
  assert.ok(candidates.size >= 20, `Discovered ${candidates.size} candidates`);
  context.diagnostic(`${candidates.size} distinct listing candidates from ${batches.length} captured searches`);
});

test("BPK follows the seed's fifth amendment and distinguishes the legal PDF from an abstract", () => {
  const base = new URL("https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023");
  const $ = load(fixture("bpk-base.html"));
  $("body").append('<div class="card-body"><h4>ABSTRAK PERATURAN</h4><a class="download-file" data-kategori="Abstrak" href="/Download/317197/abstrak.pdf">Abstrak</a></div>');
  const found = bpk.inspect($, base, "REGULATION_DETAIL");
  assert.equal(found.document?.sourceInstitution, "Badan Pemeriksa Keuangan Republik Indonesia");
  assert.equal(found.document?.legalStatus, "Berlaku");
  assert.deepEqual(found.document?.pdfLinks, ["/Download/317197/no-23-tahun-2023.pdf"]);
  const amendment = found.links.find((link) => link.href.includes("/351304/"));
  assert.equal(amendment?.kind, "RELATED_REGULATION");
  const next = bpk.inspect(load(fixture("bpk-amendment.html")), new URL(amendment!.href, base), "RELATED_REGULATION");
  assert.equal(next.document?.number, "12");
  assert.equal(next.document?.year, 2026);
  assert.ok(next.document?.relationships.some((link) => link.type === "amends" && link.href?.includes("/260195/")));
});

test("BPK retains prose-only partial revocations without inventing a detail URL", () => {
  const { document } = bpk.inspect(load(fixture("bpk-detail.html")), new URL(bpk.seeds[3]), "REGULATION_DETAIL");
  const relation = document?.relationships.find((entry) => entry.locator.includes("sebagian"));
  assert.equal(relation?.type, "revokes");
  assert.equal(relation?.href, undefined);
  assert.match(relation?.identifier ?? "", /27\/PMK\.04\/2008/);
  assert.equal(document?.effectiveOn, "2023-01-02");
});

test("BPK follows only the trade and finance categories on the captured type listing", () => {
  const $ = load('<a class="fw-bold" href="/Search?jenis=42">Peraturan Menteri Keuangan</a>' +
    '<a class="fw-bold" href="/Search?jenis=67">Peraturan Menteri Perdagangan</a>' +
    '<a class="fw-bold" href="/Search?jenis=40">Peraturan Menteri Dalam Negeri</a>');
  assert.deepEqual(bpk.inspect($, new URL("https://peraturan.bpk.go.id/Jenis/2"), "LISTING").links.map((link) => link.href),
    ["/Search?jenis=42", "/Search?jenis=67"]);
});
