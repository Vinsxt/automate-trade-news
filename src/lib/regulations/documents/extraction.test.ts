import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { chunkEvidence, loadE5Counter, maxTokens } from "./chunk";
import { extractHtml } from "./extract-html";
import { extractPdf, type PdfPage } from "./extract-pdf";
import { parseLegalPages } from "./legal";
import { reviewedProductSections } from "./product-evidence";
import { recoverRegistryPdf } from "./registry-recovery";

const context = { documentId: "document", versionId: "version", title: "Ketentuan Ekspor", identifier: "155/PMK.04/2022", guidance: false };
const count = (text: string) => text.match(/\S+/g)?.length ?? 0;
const faqUrl = "https://www.beacukai.go.id/faq-tatalaksana-ekspor";

function page(number: number, content: string[], needsOcr = false): PdfPage {
  return { number, needsOcr, original: content.join("\n"),
    lines: content.map((text) => ({ text, columns: text.split("\t"), gapBefore: false })) };
}

test("reviewed recovery binds the withheld annex to the stored original hash", () => {
  const pages = Array.from({ length: 30 }, (_, i) => page(i + 1, ["Pasal 2"], i >= 27));
  const sha = "f27fad9bb793d77e57055a63957b23636c4c4f3674d5d467f2156aafed22f646";
  assert.equal(recoverRegistryPdf(pages, sha)?.body.length, 27);
  assert.deepEqual(recoverRegistryPdf(pages, sha)?.omittedAnnex, { from: 28, through: 30 });
  assert.equal(recoverRegistryPdf(pages, "0".repeat(64)), undefined);
});

test("PMK 68/2025 retains the price bands and the branded palm olein exception", () => {
  const rows = reviewedProductSections("8ce0423fc9fc0b00d50ec713f64f2c7b4fc8fbbbc1f7cbc133d9e230d9da73d0");
  assert.equal(rows.length, 11);
  const cpo = rows.find(({ productEvidence }) => productEvidence?.code === "15111000");
  assert.equal(cpo?.parts[0].page, 9);
  assert.match(cpo!.parts[0].text, /≤680: 0, >680–730: 3.*>1380–1430: 280, >1430: 288/);
  const olein = rows.filter(({ productEvidence }) => productEvidence?.code === "15119036");
  assert.equal(olein.length, 2);
  assert.match(olein[0].productEvidence!.conditions, /lihat baris 25/);
  assert.equal(olein[1].productEvidence?.qualified, true);
  assert.match(olein[1].parts[0].text, /≤25 kg[\s\S]*>1430: 81/);
});

test("quarantine excerpts preserve export rows and tariff-line-specific document choices", () => {
  const rows = reviewedProductSections("482f60590d73f64ba0ad2366d0fc34d670f6b4cc1cee3a500d9fd58be047dce0");
  assert.equal(rows.length, 7);
  assert.ok(rows.every((row) => (row.parts[0].page ?? 0) >= 303 && row.productEvidence?.requirement === "inspection"));
  const cocoaPowder = rows.find((row) => row.productEvidence?.code === "18050000")!;
  assert.equal(cocoaPowder.parts[0].page, 359);
  assert.match(cocoaPowder.parts[0].text, /KT-1, KT-2 atau KT-4/);
  const coffee = rows.find((row) => row.productEvidence?.code === "09011120")!;
  assert.match(coffee.parts[0].text, /KT-1 atau KT-2/);
  assert.equal(rows.some((row) => row.productEvidence?.code === "94036010"), false);
});

test("historical annex rows retain their source line, edition and shipment exception", () => {
  const coffee = reviewedProductSections("93c23f10aa3f1d96de4c4372448ab25be5efa9f86063d29dc82d5f10fccae61e");
  assert.deepEqual(coffee.map(({ productEvidence }) => productEvidence?.code), ["09011110", "09011190"]);
  assert.ok(coffee.every(({ parts, productEvidence }) => parts[0].page === 9 && productEvidence?.edition === "BTKI 2017"));
  const palm = reviewedProductSections("1b5a29acacbcadea7446a311aa197a084caecce83fe689ab2c156e23e40384eb");
  assert.deepEqual(palm.map(({ productEvidence }) => productEvidence?.row), ["1", "2", "3", "4", "5"]);
  const olein = palm.find(({ productEvidence }) => productEvidence?.code === "15119036")!;
  assert.match(olein.parts[0].text, /25 kg/);
  assert.match(olein.productEvidence!.conditions, /27 April 2022.*23 Mei 2022/);
});

test("keeps an article across pages and preserves exceptions, thresholds and footnotes", () => {
  const parsed = parseLegalPages([
    page(2, ["- 2 -", "BABI", "Ketentuan Umum", "Pasal 1", "( 1) Barang tidak dapat diekspor"]),
    page(3, ["- 3 -", "kecuali memenuhi batas 10 kg.", "Pasal 2 ayat (1) tetap berlaku.", "* Berlaku sejak 1 Mei 2026.", "Pasal 2", "(1) Ketentuan lain."]),
    page(4, [], true),
    page(5, ["LAMPIRAN I", "Pos Tarif/HS\tUraian Barang\tPersyaratan", "1006.30\tBeras\tPersetujuan Ekspor"]),
  ]);
  const chunks = chunkEvidence(parsed.sections, context, count);
  const article = chunks.find((chunk) => chunk.article === "1");
  assert.equal(article?.page_start, 2);
  assert.equal(article?.page_end, 3);
  assert.match(article!.cleaned_text, /tidak dapat diekspor\s+kecuali memenuhi batas 10 kg/);
  assert.match(article!.cleaned_text, /Pasal 2 ayat \(1\).*1 Mei 2026/);
  assert.deepEqual(parsed.ocrPages, [4]);
  assert.deepEqual(parsed.tablePages, [5]);
  assert.ok(chunks.every((chunk) => !chunk.original_text.includes("1006.30")));
  assert.deepEqual(chunks, chunkEvidence(parsed.sections, context, count));
});

test("splits an oversized provision at source boundaries and retains the tail", () => {
  const text = Array.from({ length: 1000 }, (_, index) => `kata${index}`).join(" ");
  const chunks = chunkEvidence([{ article: "1", parts: [{ original: text, text, page: 8 }] }], context, count);
  assert.ok(chunks.length > 2);
  assert.ok(chunks.every((chunk) => chunk.token_count <= maxTokens && chunk.page_start === 8));
  assert.ok(chunks.at(-1)!.original_text.endsWith("kata999"));
  assert.deepEqual(new Set(chunks.flatMap((chunk) => chunk.original_text.split(" "))), new Set(text.split(" ")));
});

test("keeps official FAQ questions with answers and links, and labels simple table rows", async () => {
  const fixture = new URL("../crawler/fixtures/djbc-faq.html", import.meta.url);
  const faq = extractHtml(await readFile(fixture, "utf8"), faqUrl);
  const chunks = chunkEvidence(faq.sections, { ...context, guidance: true }, count);
  assert.equal(chunks.length, 2);
  assert.match(chunks[0].embedding_text, /Bagaimana prosedur pembetulan data PEB\?[\s\S]+Pembetulan diajukan melalui SKP/);
  assert.equal(chunks[0].locator.links?.[0].url, "https://www.beacukai.go.id/tata-laksana-ekspor");
  const table = extractHtml("<main><table><tr><th>HS</th><th>Barang</th></tr><tr><td>1006.30</td><td>Beras</td></tr></table></main>", faqUrl);
  assert.equal(table.sections[0].parts[1].text, "HS: 1006.30 | Barang: Beras");
  assert.ok(table.sections[0].parts[1].atomic);
});

test("image-only PDF pages are assigned to OCR without producing text chunks", async () => {
  const stream = "q 200 0 0 200 0 0 cm BI /W 1 /H 1 /CS /RGB /BPC 8 /F /AHx ID ff0000> EI Q";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const xref = body.length;
  body += `xref\n0 5\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const { pages } = await extractPdf(Buffer.from(body));
  const result = parseLegalPages(pages);
  assert.deepEqual(result.ocrPages, [1]);
  assert.deepEqual(result.sections, []);
});

test("extracts the previously captured official PDFs with the actual E5 tokenizer", {
  skip: !process.env.REGULATION_TEST_SAMPLES || !process.env.REGULATION_E5_TOKENIZER,
}, async () => {
  const countE5 = await loadE5Counter(process.env.REGULATION_E5_TOKENIZER!);
  for (const [file, expectedPages, expectedArticle] of [
    ["bpk-pdf.body", 30, "1"], ["amendment-pdf.body", 500, "51B"], ["djbc-pdf.body", 98, "2A"],
  ] as const) {
    const { pages } = await extractPdf(await readFile(join(process.env.REGULATION_TEST_SAMPLES!, file)));
    const parsed = parseLegalPages(pages);
    const chunks = chunkEvidence(parsed.sections, context, countE5);
    assert.equal(pages.length, expectedPages);
    assert.ok(chunks.some((chunk) => chunk.article === expectedArticle && chunk.page_start));
    assert.ok(chunks.every((chunk) => chunk.token_count === countE5(chunk.embedding_text) && chunk.token_count <= maxTokens));
    if (file === "amendment-pdf.body") {
      assert.ok(parsed.tablePages.includes(9));
      assert.ok(!chunks.some((chunk) => chunk.page_start === 9));
    }
  }
  const faq = extractHtml(await readFile(join(process.env.REGULATION_TEST_SAMPLES!, "djbc-faq.body"), "utf8"), faqUrl);
  assert.ok(faq.sections.length >= 20);
  assert.ok(faq.sections.every((section) => section.question && section.parts.length));
});
