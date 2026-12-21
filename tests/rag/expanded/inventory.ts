import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { reviewedProductSections } from "../../../src/lib/regulations/documents/product-evidence";
import { chunks } from "../corpus";

// Frozen review date, not a claim of current status.
export const asOf = "2026-12-11";
const ledger = readFileSync("docs/regulations/batch-production-eligibility.md", "utf8").split("\n");
const assets = [
  ["Permendag 109/2018", "34fae785", "bn1647-2018.pdf"],
  ["Permendag 22/2022", "1b5a29ac", ""],
  ["Permenperin 9/2025", "1871004b", "permenperin-no-9-tahun-2025.pdf"],
  ["Perbarantin 5/2025", "482f6059", "perbarantin-no-5-tahun-2025.pdf"],
  ["PMK 68/2025", "8ce0423f", "permenkeu-no-68+-tahun-2025.pdf"],
  ["PMK 38/2024", "1aae3973", "https://jdih.kemenkeu.go.id/dok/pmk-38-tahun-2024/files"],
  ["Permendag 1/2026", "b292a552", "permendag-no-1-tahun-2026.pdf"],
  ["Permendag 5/2026", "de630d8b", "permendag-no-5-tahun-2026.pdf"],
  ["PMK 155/PMK.04/2022", "customs", chunks[0].source.official_url],
  ["Permendag 23/2023", "trade", chunks[2].source.official_url],
  // Real title-only distractors. No article text inferred.
  ["Permendag 23/2022", "title", ""],
  ["Permendag 20/2023", "title", ""],
];
const starts: Record<string, string> = {
  "PMK 68/2025": "2025-10-22",
  "Perbarantin 5/2025": "2025-02-28",
  "Permendag 22/2022": "2022-04-28",
  "Permendag 23/2023": "2023-07-19",
};
export const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const uuid = (s: string) =>
  digest(s)
    .slice(0, 32)
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
export const documents = assets.map(([name, key, url]) => {
  const line = ledger.find((l) => l.startsWith("| **" + name + "**"));
  assert.ok(line, name);
  const [, heading, link, review] = line.split("|").map((s) => s.trim());
  const [, regulation_type, regulation_number, year] = /^(\w+) (.+)\/(\d{4})$/.exec(name)!;
  return {
    name,
    key,
    review,
    id: uuid(name),
    title: heading.split("**. ")[1],
    regulation_type,
    regulation_number: key === "customs" ? regulation_number + "/" + year : regulation_number,
    regulation_year: Number(year),
    category: "legislation",
    official_url: url.startsWith("https:")
      ? url
      : url
        ? "https://peraturan.go.id/files/" + url
        : link.split("(")[1].split(")")[0],
    first_discovered_at: asOf,
    last_checked_at: asOf,
    effective_on: starts[name] ?? null,
  };
});
const hashes = readFileSync("src/lib/regulations/documents/product-evidence.ts", "utf8").match(/[a-f0-9]{64}/g)!;
export const rows = documents.flatMap((doc) => {
  const hash = hashes.find((h) => h.startsWith(doc.key));
  const sections = hash ? reviewedProductSections(hash) : [];
  const parts = sections.map((s) => ({
    label:
      doc.key + "-" + s.productEvidence!.code + "-" + s.productEvidence!.requirement + "-" + s.productEvidence!.row,
    article: s.article ?? null,
    paragraph: null, // Product sections store paragraph references in text, without part markers.
    annex: s.annex ?? null,
    page_start: s.parts[0].page,
    original_text: s.parts[0].original,
    section_heading: s.heading,
    product: s.productEvidence,
  }));
  const basic = chunks
    .filter((c) => c.document_id === doc.key)
    .map((c) => ({
      label: c.id,
      article: c.article,
      paragraph: c.paragraph,
      annex: null,
      page_start: c.page_start,
      original_text: c.original_text,
      section_heading: null,
      product: undefined,
    }));
  const titles =
    doc.key === "title"
      ? [
          {
            label: doc.name,
            article: null,
            paragraph: null,
            annex: null,
            page_start: null,
            original_text: doc.title,
            section_heading: null,
            product: undefined,
          },
        ]
      : [];
  assert.ok(parts.length + basic.length + titles.length, doc.name);
  return [...parts, ...basic, ...titles].map((c, i) => ({
    ...c,
    source: doc,
    asset: hash ?? (titles.length ? "ledger title" : "tests/rag/corpus.ts"),
    id: uuid(c.label),
    document_id: doc.id,
    document_version_id: doc.id,
    extraction_id: doc.id,
    chunker_version: "fixture",
    page_end: c.page_start,
    sequence_no: i * 2,
    content_sha256: digest(c.original_text),
    locator: { productEvidence: c.product },
    hs_codes: c.product ? [c.product.code] : [],
    hs_verified_on: c.product ? (c.product.verifiedOn ?? "2026-12-04") : null,
    hs_edition: c.product?.edition ?? null,
  }));
});
assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
assert.equal(new Set(rows.map((r) => r.original_text)).size, rows.length);
if (process.argv.includes("--inventory")) console.log(JSON.stringify(rows, null, 2));
