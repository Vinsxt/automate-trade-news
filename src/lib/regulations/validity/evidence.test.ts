import assert from "node:assert/strict";
import { readFile, readFileSync } from "node:fs";
import { promisify } from "node:util";
import { join } from "node:path";
import test from "node:test";
import { load } from "cheerio";
import { bpk } from "../crawler/adapters/bpk";
import { legislation } from "../crawler/adapters/common";
import { extractPdf } from "../documents/extract-pdf";
import { parseLegalPages } from "../documents/legal";
import { jakartaDate, parseLegalDate } from "./dates";
import { legalPdfEvidence } from "./provisions";
import { instrumentKey, relationshipScope, scopedRepealFromNote } from "./relationships";
import { normalizeLegalStatus } from "./status";

test("keeps regulatory chronology independent and rejects ambiguous or impossible dates", () => {
  assert.deepEqual(["1 Januari 2025", "17 Agustus 2023", "31 Desember 2026", "17/8/2023", "02-03-2024", "31 Februari 2025", "2025"].map(parseLegalDate),
    ["2025-01-01", "2023-08-17", "2026-12-31", "2023-08-17", null, null, null]);
  const document = legislation({ judul: "Peraturan Menteri Perdagangan Nomor 23 Tahun 2023",
    "tanggal penetapan / pengundangan": "13/7/2023 / 14/7/2023", "tanggal publikasi": "17 Juli 2023" }, [], []);
  assert.equal(document?.enactedOn, "2023-07-13");
  assert.equal(document?.promulgatedOn, "2023-07-14");
  assert.equal(document?.publishedOn, "2023-07-17");
  assert.equal(document?.effectiveOn, undefined);
  assert.equal(jakartaDate("2025-12-31T17:00:00Z"), "2026-01-01");
});

test("keeps ambiguous status and amendments separate from explicit repeal", () => {
  assert.deepEqual(["Berlaku (diubah)", "Diubah", "Dicabut", "Dicabut sebagian", "Tidak berlaku", "Kedaluwarsa", "Belum berlaku"]
    .map(normalizeLegalStatus), ["ACTIVE", "UNKNOWN", "REPEALED", "UNKNOWN", "UNKNOWN", "EXPIRED", "NOT_YET_EFFECTIVE"]);
  assert.equal(instrumentKey("PMK Nomor 155/PMK.04/2022"), instrumentKey("Peraturan Menteri Keuangan Nomor 155/PMK.04/2022 Tahun 2022"));
});

test("discovers all five formal amendment links from the captured BPK base record", () => {
  const html = readFileSync(new URL("../crawler/fixtures/bpk-base.html", import.meta.url));
  const base = bpk.inspect(load(html), new URL(bpk.seeds[2]), "REGULATION_DETAIL");
  assert.deepEqual(base.document?.relationships.filter((edge) => edge.type === "amended_by")
    .map((edge) => instrumentKey(edge.identifier)).sort(),
  ["permendag:11:2024", "permendag:12:2026", "permendag:21:2024", "permendag:5:2026", "permendag:9:2025"]);
  assert.equal(base.links.filter((link) => link.kind === "RELATED_REGULATION").length, 5);
  assert.ok(base.document?.relationships.every((edge) => relationshipScope(edge) === "partial"));
});

test("represents the later coal measure as a scoped repeal", () => {
  const note = "Ketentuan mengenai Ekspor Batubara sebagaimana dimaksud dalam Pasal 52C dan ketentuan Batubara dalam Lampiran I Peraturan Menteri Perdagangan Nomor 23 Tahun 2023 dicabut dan dinyatakan tidak berlaku.";
  const relation = scopedRepealFromNote(note);
  assert.equal(relation?.scope, "partial");
  assert.deepEqual(relation?.provisions?.map(({ article, annex }) => article ?? annex), ["52C", "I"]);
  assert.ok(relation?.provisions?.every((item) => item.qualifier && item.operation === "remove"));
});

test("extracts a direct amendment of an article named before its instrument", () => {
  const title = "PMK Nomor 111 Tahun 2023 tentang Perubahan Atas PMK Nomor 96 Tahun 2023";
  const lines = ["Pasal I Ketentuan Pasal 76 Peraturan Menteri Keuangan Nomor 96 Tahun 2023, diubah sehingga berbunyi.",
    "Pasal II Peraturan Menteri ini mulai berlaku pada tanggal 17 Oktober 2023."];
  const result = legalPdfEvidence(title, [{ number: 2, original: lines.join("\n"), needsOcr: false,
    lines: lines.map((text) => ({ text, columns: [text], gapBefore: false })) }], []);
  assert.deepEqual(result.relationships[0]?.provisions, [{ operation: "amend", article: "76", effectiveOn: "2023-10-17" }]);
});

test("finds inserted articles and replaced annexes in the signed fifth amendment", {
  skip: !process.env.REGULATION_TEST_SAMPLES,
}, async () => {
  const bytes = await promisify(readFile)(join(process.env.REGULATION_TEST_SAMPLES!, "amendment-pdf.body"));
  const { pages } = await extractPdf(bytes);
  const evidence = legalPdfEvidence("Permendag Nomor 12 Tahun 2026 tentang Perubahan Kelima atas Peraturan Menteri Perdagangan Nomor 23 Tahun 2023",
    pages, parseLegalPages(pages).tablePages);
  const operations = evidence.relationships.flatMap((edge) => edge.provisions ?? []).map((change) =>
    [change.operation, change.article ?? change.annex]);
  assert.deepEqual(operations, [["insert", "51B"], ["insert", "51C"], ["replace", "I"], ["replace", "IV"], ["replace", "V"]]);
});
