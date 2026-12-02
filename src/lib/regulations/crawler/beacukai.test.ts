import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { load } from "cheerio";
import { beacukai } from "./adapters/beacukai";
import { isRelevant } from "./filters";

const fixture = (file: string) => load(readFileSync(new URL(`./fixtures/${file}`, import.meta.url)));

test("extracts DJBC procedure sections and legal citations without CTA, footer, menu or a site-wide date", () => {
  const url = new URL(beacukai.seeds[1]);
  const { document } = beacukai.inspect(fixture("djbc-procedure.html"), url, "GUIDANCE_PAGE");
  assert.equal(document?.category, "procedure");
  const content = document.guidanceContent!;
  assert.equal(content.sourceUrl, url.href);
  assert.equal(content.publishedAt, null);
  assert.equal(content.updatedAt, null);
  assert.deepEqual(content.sections.map((section) => section.heading), [
    "Dasar Hukum", "Prosedur Kepabeanan Ekspor", "Alur Dokumen Pemberitahuan Ekspor Barang",
  ]);
  assert.equal(document.relationships.length, 2);
  assert.equal(document.relationships[0]?.type, "references");
  assert.match(document.relationships[1].identifier, /106\/PMK/);
  assert.doesNotMatch(document.guidance!, /Info Selengkapnya|Build|Klik Di Sini/);
  assert.deepEqual(content.links, []);
});

test("keeps each distinct FAQ question with its answer and official links", () => {
  const { document, links } = beacukai.inspect(fixture("djbc-faq.html"), new URL(beacukai.seeds[2]), "GUIDANCE_PAGE");
  assert.equal(document?.category, "faq");
  assert.equal(document.guidanceContent?.faq.length, 2);
  assert.match(document.guidanceContent!.faq[0].answer, /SKP/);
  assert.ok(links.some((link) => link.href.endsWith("/mandatory-upload-dokap-peb")));
  assert.ok(document.guidanceContent?.links.some((link) => link.url.endsWith("/tata-laksana-ekspor")));
  assert.doesNotMatch(document.guidance!, /Kebijakan Privasi/);
});

test("finds the verified extensionless customs PDF without classifying its landing page as legislation", () => {
  const url = new URL("https://www.beacukai.go.id/undang-undang-pabean");
  const { document } = beacukai.inspect(fixture("djbc-law.html"), url, "GUIDANCE_PAGE");
  assert.equal(document?.category, "guidance");
  assert.ok(isRelevant(document));
  assert.deepEqual(document.pdfLinks, ["https://onewebfile.beacukai.go.id/cdn/download/file/68635d70846e515ab1562f90"]);
});
