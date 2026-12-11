import { readProductEvidence } from "./product-evidence";
import type { PdfPage } from "./extract-pdf";
import type { legalPdfEvidence } from "../validity/provisions";

type Recovery = {
  bodyThrough?: number;
  revision?: number;
  signing?: { page: number; date: string; gazette: number };
  legal?: Pick<ReturnType<typeof legalPdfEvidence>, "starts" | "relationships">;
};

// Reviewed against the rendered official originals using local Indonesian/English OCR.
// Bind every page decision to the stored bytes. A new version must pass normal extraction.
const reviewed: Record<string, Recovery> = {
  "6a05ec022d7b74e2f7257abc643803d7a0c52bb79d389848e43e63004a2166ca": { // Permendag 10/2024
    bodyThrough: 4,
    signing: { page: 4, date: "31 Mei 2024", gazette: 288 },
    legal: {
      starts: [],
      relationships: [{
        type: "amends", scope: "partial", identifier: "Peraturan Menteri Perdagangan Nomor 22 Tahun 2023",
        locator: "Pasal I angka 1–2, PDF 3", evidence: "Ketentuan Pasal 6 diubah. Ketentuan Lampiran diubah.",
        provisions: [
          { operation: "amend", article: "6", effectiveOn: "2024-06-01" },
          { operation: "replace", annex: "Lampiran", effectiveOn: "2024-06-01" },
        ],
      }],
    },
  },
  "5510a6389c40ba5028856c42ce7578dc2bf50f441f48676aa5468dca7a300069": { // Permendag 11/2024
    bodyThrough: 5,
    signing: { page: 5, date: "31 Mei 2024", gazette: 289 },
    legal: {
      starts: [],
      relationships: [{
        type: "amends", scope: "partial", identifier: "Peraturan Menteri Perdagangan Nomor 23 Tahun 2023",
        locator: "Pasal I angka 1–2, PDF 3–4", evidence: "Ketentuan Pasal 49 diubah. Ketentuan Lampiran diubah.",
        provisions: [
          { operation: "amend", article: "49", effectiveOn: "2024-06-01" },
          { operation: "replace", annex: "I", effectiveOn: "2024-06-01" },
        ],
      }],
    },
  },
  "10d442715c78b3dfb07aa57026e9736e8cdb636399cdefefff91cf5a77bf26cc": { // Permendag 6/2026
    bodyThrough: 4,
    signing: { page: 4, date: "26 Maret 2026", gazette: 198 },
    legal: {
      starts: [],
      relationships: [{
        type: "amends", scope: "partial", identifier: "Peraturan Menteri Perdagangan Nomor 22 Tahun 2023",
        locator: "Pasal I, PDF 3", evidence: "Lampiran Peraturan Menteri Perdagangan Nomor 22 Tahun 2023 diubah.",
        provisions: [{ operation: "replace", annex: "Lampiran", effectiveOn: "2026-04-01" }],
      }],
    },
  },
  "8620cf012088392f56ba57f83b51854f0a5605f7ef90d45ac8514c61161a81b8": { // Permendag 22/2023
    bodyThrough: 5,
    legal: { starts: [{ page: 5, effectiveOn: "2023-07-19", wording: "Peraturan Menteri ini mulai berlaku setelah 7 (tujuh) hari kerja terhitung sejak tanggal diundangkan." }], relationships: [] },
  },
  "c3b8e7bdbbc6342f4a5f41dad82757862e9f2d7418f408abd6a97c3ea444630e": { // Permendag 23/2023
    bodyThrough: 46,
    legal: {
      starts: [{ page: 45, effectiveOn: "2023-07-19", wording: "Pasal 54 — Peraturan Menteri ini mulai berlaku setelah 7 (tujuh) hari kerja terhitung sejak tanggal diundangkan." }],
      relationships: [{
        type: "revokes", scope: "document", identifier: "Peraturan Menteri Perdagangan Nomor 19 Tahun 2021",
        locator: "Pasal 53, PDF 45", evidence: "Peraturan Menteri Perdagangan Nomor 19 Tahun 2021 tentang Kebijakan dan Pengaturan Ekspor dicabut dan dinyatakan tidak berlaku.",
      }],
    },
  },
  "e5ed8ec3b4aaa20d2200e4b5750e1ae5740ab8a9ed1e8aaa7ddbb82f4766f596": { bodyThrough: 9 }, // Permendag 32/2022
  "e01776185607316f0c9118b3d9c48c5a19be0caea4ea73dc18d1ca867c5862cb": { bodyThrough: 15 }, // Permendag 24/2018
  "89c3a193e0824331ce81d57ace991645e3649ea622effef7174c94d37efaf008": { // Permendag 19/2021
    bodyThrough: 50,
    legal: {
      starts: [{ page: 49, effectiveOn: "2021-11-15", wording: "Pasal 51 — Peraturan Menteri ini mulai berlaku setelah 228 (dua ratus dua puluh delapan) hari terhitung sejak tanggal diundangkan." }],
      relationships: ["Peraturan Menteri Perdagangan Nomor 109 Tahun 2018", "Peraturan Menteri Perdagangan Nomor 80 Tahun 2019"].map((identifier) => ({
        type: "revokes", scope: "document", identifier, locator: "Pasal 50 huruf r, PDF 49",
        evidence: "Peraturan Menteri Perdagangan Nomor 109 Tahun 2018 tentang Ketentuan Ekspor Kopi sebagaimana telah diubah dengan Peraturan Menteri Perdagangan Nomor 80 Tahun 2019 dicabut dan dinyatakan tidak berlaku.",
      })),
    },
  },
  "93c23f10aa3f1d96de4c4372448ab25be5efa9f86063d29dc82d5f10fccae61e": { // Permendag 80/2019
    bodyThrough: 8,
    legal: {
      starts: [{ page: 8, effectiveOn: "2019-11-22", wording: "Pasal II — Peraturan Menteri ini mulai berlaku setelah 30 (tiga puluh) hari terhitung sejak tanggal diundangkan." }],
      relationships: [{
        type: "amends", scope: "partial", identifier: "Peraturan Menteri Perdagangan Nomor 109 Tahun 2018",
        locator: "Pasal I angka 6–7, PDF 7", evidence: "Lampiran I dan Lampiran II diubah dan Lampiran III dihapus.",
        provisions: [
          { operation: "replace", annex: "Lampiran I", effectiveOn: "2019-11-22" },
          { operation: "replace", annex: "Lampiran II", effectiveOn: "2019-11-22" },
          { operation: "remove", annex: "Lampiran III", effectiveOn: "2019-11-22" },
        ],
      }],
    },
  },
  "60fe4f258fa7af54158c00bca3b5fa95bc88ee1b508df88de9d8e5ee7b8d1aee": { // Permendag 8/2025
    bodyThrough: 4,
    signing: { page: 4, date: "10 Maret 2025", gazette: 166 },
    legal: {
      starts: [{ page: 3, effectiveOn: "2025-03-14", wording: "Pasal II — Peraturan Menteri ini mulai berlaku setelah 4 (empat) hari kerja terhitung sejak tanggal diundangkan." }],
      relationships: [{
        type: "amends", scope: "partial", identifier: "Peraturan Menteri Perdagangan Nomor 22 Tahun 2023",
        locator: "Pasal I angka 1–2, PDF 3", evidence: "Pasal 6B disisipkan dan Lampiran diubah.",
        provisions: [
          { operation: "insert", article: "6B", effectiveOn: "2025-03-14" },
          { operation: "replace", annex: "Lampiran", effectiveOn: "2025-03-14" },
        ],
      }],
    },
  },
  "b4ba8fdb6860aee0aaa568f2f0e5492ffdd2608c3807292b0ef25187ea2e59fc": { // Permendag 30/2022
    bodyThrough: 16,
    legal: {
      starts: [],
      relationships: [{
        type: "revokes", scope: "document", identifier: "Peraturan Menteri Perdagangan Nomor 22 Tahun 2022",
        locator: "Pasal 20, PDF 15",
        evidence: "Peraturan Menteri Perdagangan Nomor 22 Tahun 2022 tentang Larangan Sementara Ekspor CPO, RBD Palm Oil, RBD Palm Olein, dan UCO dicabut pada saat Peraturan Menteri ini mulai berlaku.",
      }],
    },
  },
  "1b5a29acacbcadea7446a311aa197a084caecce83fe689ab2c156e23e40384eb": { bodyThrough: 6, revision: 2 }, // Permendag 22/2022
  "00eda7e32551736e3ea07f456695b1be59bc1536ceff049af9c0b370908fbfa6": { bodyThrough: 14 }, // Permendag 38/2022
  "1871004be501f437f7e5a8d3523bdcfd62b86c4be1ebecdd4788b3c5a9f9abb8": { // Permenperin 9/2025
    bodyThrough: 40,
    signing: { page: 40, date: "24 Januari 2025", gazette: 62 },
    legal: {
      starts: [{ page: 39, effectiveOn: "2025-07-24", wording: "Pasal 58 — Peraturan Menteri ini mulai berlaku setelah 6 (enam) bulan terhitung sejak tanggal diundangkan." }],
      relationships: [{
        type: "revokes", identifier: "Peraturan Menteri Perindustrian Nomor 76/M-IND/PER/9/2015",
        scope: "document", locator: "Pasal 57 huruf a, PDF 39",
        evidence: "Peraturan Menteri Perindustrian Nomor 76/M-IND/PER/9/2015 tentang Pemberlakuan Standar Nasional Indonesia Ban Secara Wajib dicabut dan dinyatakan tidak berlaku.",
      }],
    },
  },
  "5ad948fd449f8cbad4b1c3c499803ba141b68938d64fb33bb8fbe0a302374f2f": { // Permenperin 24/2026
    bodyThrough: 9,
    signing: { page: 9, date: "17 September 2026", gazette: 642 },
    legal: {
      starts: [],
      relationships: [{
        type: "amends", identifier: "Peraturan Menteri Perindustrian Nomor 9 Tahun 2025",
        scope: "partial", locator: "Pasal I angka 1–4, PDF 3–8",
        evidence: "Pasal 10 dan Pasal 11 ayat (1) diubah, Pasal 53A ditambahkan, dan Lampiran diganti.",
        provisions: [
          { operation: "amend", article: "10", effectiveOn: "2026-09-17" },
          { operation: "amend", article: "11", paragraph: "1", effectiveOn: "2026-09-17" },
          { operation: "insert", article: "53A", effectiveOn: "2026-09-17" },
          { operation: "replace", annex: "Lampiran", effectiveOn: "2026-09-17" },
        ],
      }],
    },
  },
  "34fae785311379b1f4b526080fb6269f90f37cd487a32b5dfc68882d21b05eca": { // Permendag 109/2018
    bodyThrough: 12,
    revision: 2,
    legal: {
      starts: [{ page: 12, effectiveOn: "2019-01-12", wording: "Pasal 26 — Peraturan Menteri ini mulai berlaku setelah 30 (tiga puluh) hari terhitung sejak tanggal diundangkan." }],
      relationships: [
        "Peraturan Menteri Perdagangan Nomor 41/M-DAG/PER/9/2009",
        "Peraturan Menteri Perdagangan Nomor 10/M-DAG/PER/5/2011",
      ].map((identifier) => ({
        type: "revokes", scope: "document", identifier, locator: "Pasal 25 huruf b, PDF 11–12",
        evidence: "Peraturan Menteri Perdagangan Nomor 41/M-DAG/PER/9/2009 sebagaimana telah diubah dengan Peraturan Menteri Perdagangan Nomor 10/M-DAG/PER/5/2011 dicabut dan dinyatakan tidak berlaku.",
      })),
    },
  },
  "482f60590d73f64ba0ad2366d0fc34d670f6b4cc1cee3a500d9fd58be047dce0": { // Perbarantin 5/2025
    bodyThrough: 3,
    signing: { page: 3, date: "28 Februari 2025", gazette: 140 },
    legal: {
      starts: [{ page: 2, effectiveOn: "2025-02-28", wording: "Pasal II — Peraturan Badan ini mulai berlaku pada tanggal diundangkan." }],
      relationships: [{
        type: "amends", identifier: "Peraturan Badan Karantina Indonesia Nomor 1 Tahun 2024", scope: "partial",
        locator: "Pasal I angka 1–2, PDF 2",
        evidence: "Pasal 4 ditambah ayat (3) dan Lampiran Peraturan Badan Karantina Indonesia Nomor 1 Tahun 2024 diganti.",
        provisions: [
          { operation: "insert", article: "4", paragraph: "3", effectiveOn: "2025-02-28" },
          { operation: "replace", annex: "Lampiran", effectiveOn: "2025-02-28" },
        ],
      }],
    },
  },
  "b292a552838705c8cac0d37f76f6bc706e5c13ed0e11d13da2b72ebaa3c81f7a": { bodyThrough: 19, revision: 2, signing: { page: 19, date: "14 Januari 2026", gazette: 20 } }, // Permendag 1/2026
  "ecb587ad6eb21c94a8d157be19a7b9b6f979baf23d8728e280d7d73740551694": { bodyThrough: 7, signing: { page: 7, date: "29 April 2026", gazette: 278 } }, // Permendag 12/2026

  "0951119ca4a56589013bb479b31a0fab6934b41ab10bf69690215444ffcf24c2": { bodyThrough: 6 }, // PMK 125/2021
  "f27fad9bb793d77e57055a63957b23636c4c4f3674d5d467f2156aafed22f646": { bodyThrough: 27 }, // PMK 155/2022
  "b401189e55b3ac06dd28806cf86b9aa291bfa3e9f34774f390476db09358e1b2": { bodyThrough: 19 }, // PMK 179/2019
  "19f4e22e65d1ed608733e0d715272c70a083bc20d6d88aa9dcb4acf18974768d": { bodyThrough: 125 }, // PMK 237/2020
  "1aae39738025e45c5a2020417f54e36eff0b936b4d1ef92f18aefa42a23479aa": { bodyThrough: 10, signing: { page: 10, date: "3 Juni 2024", gazette: 294 } }, // PMK 38/2024
  "8ce0423fc9fc0b00d50ec713f64f2c7b4fc8fbbbc1f7cbc133d9e230d9da73d0": { // PMK 68/2025
    bodyThrough: 4,
    signing: { page: 4, date: "15 Oktober 2025", gazette: 830 },
    legal: {
      starts: [{ page: 3, effectiveOn: "2025-10-22", wording: "Pasal II — Peraturan Menteri ini mulai berlaku setelah 7 (tujuh) hari terhitung sejak tanggal diundangkan." }],
      relationships: [{
        type: "amends", identifier: "Peraturan Menteri Keuangan Nomor 38 Tahun 2024", scope: "partial",
        locator: "Pasal I angka 1–4, PDF 2–3",
        evidence: "Ketentuan ayat (2) Pasal 2 dan Pasal 9 diubah, Pasal 12A disisipkan, Lampiran huruf B dan huruf C diubah dan Lampiran huruf G ditambahkan.",
        provisions: [
          { operation: "amend", article: "2", paragraph: "2", effectiveOn: "2025-10-22" },
          { operation: "amend", article: "9", effectiveOn: "2025-10-22" },
          { operation: "insert", article: "12A", effectiveOn: "2025-10-22" },
          { operation: "replace", annex: "Lampiran B", effectiveOn: "2025-10-22" },
          { operation: "replace", annex: "Lampiran C", effectiveOn: "2025-10-22" },
          { operation: "insert", annex: "Lampiran G", effectiveOn: "2025-10-22" },
        ],
      }],
    },
  },
  "a29bce402c48effa9915cec3fd5580dd3145c150cade23c2d6ff073fa512b97f": { bodyThrough: 21, signing: { page: 21, date: "3 Februari 2025", gazette: 72 } }, // PMK 4/2025
  "9aeff1c499abfa17242bf539d8aed8db235d8ab3de76c9a41b2191547b0e766f": { signing: { page: 20, date: "31 Desember 2024", gazette: 1088 } }, // PMK 114/2024
  "d3f123d2e537cceda366597b6fda63ea1fa415c87ecba6824e07a9b6c119fc41": { signing: { page: 59, date: "31 Desember 2024", gazette: 1089 } }, // PMK 115/2024
  "fbb2ec952e6b744958e3ce0b432032b6285f2e707df66487911edd574d3f25c2": { signing: { page: 22, date: "31 Juli 2026", gazette: 531 } }, // PMK 51/2026
  "d6493908235dd2e26d1e0e4eec918c2afdb584ea85a8fc0af2ab2e7989571986": { bodyThrough: 4 }, // PMK 71/2023
  "75b7cf120ca95125c2ffef41eb642f40dcb4547e224805b82d77f8f8c6f14c69": { bodyThrough: 53 }, // PMK 96/2023
  "691d90a3586a918863e1d7337abf7066c153d8dbb4454c1d9eee3f2e257a0f3e": { bodyThrough: 7 }, // Permendag 10/2016
  "068101df937b503251f7d3b819e53a686ee2dc53448f5d114bac5dccf0c9b25f": { bodyThrough: 8 }, // Permendag 19/2022
  "1ea899bd0eb8c4eeff2697a7699a183865dbba5e14e1e011780bf1ebfeeb87f8": { bodyThrough: 6 }, // Permendag 20/2023
  "bfc47fbc45bff7996d533502e09f623624ddb562cfc33e29917c753147fa3489": { signing: { page: 11, date: "29 Oktober 2026", gazette: 734 } }, // Permendag 26/2026
  "52b3763631d6b5c915c9c1f6ae720a83608b2da9133c250cc3937cf85c65239b": { bodyThrough: 8 }, // Permendag 37/2022
  "38c922307e3ab995f7fdc8b9b9e20d54d78fecc2b44428b1ff9e9c4ec8a98722": { signing: { page: 7, date: "22 Desember 2025", gazette: 1105 } }, // Permendag 46/2025
  "de630d8b40fd4316f72f5e2bf5d3813ffac3ca81114408e8b914d3d53981d1f1": { bodyThrough: 21, signing: { page: 21, date: "26 Maret 2026", gazette: 197 } }, // Permendag 5/2026
  "4f94003acf7097873b4beda1ea86fdb93d9f9d92aa0f6a24a660975cba5ec6e4": { signing: { page: 7, date: "20 Mei 2026", gazette: 58 } }, // PP 24/2026
};

export function overlapsOmittedAnnex(chunk: { page_start: number | null; page_end: number | null }, omitted: unknown) {
  if (omitted == null) return false;
  if (typeof omitted !== "object" || !("from" in omitted) || !("through" in omitted) ||
      typeof omitted.from !== "number" || typeof omitted.through !== "number" ||
      chunk.page_start == null || chunk.page_end == null) return true;
  return chunk.page_end >= omitted.from && chunk.page_start <= omitted.through;
}

export function excludesProductionAnnex(
  chunk: Parameters<typeof overlapsOmittedAnnex>[0] & { annex: string | null; locator: unknown },
  omitted: unknown,
  reviewedLegislation: boolean,
) {
  return overlapsOmittedAnnex(chunk, omitted) && !(reviewedLegislation &&
    chunk.page_start != null && chunk.page_start === chunk.page_end && chunk.annex && readProductEvidence(chunk.locator));
}

export function reviewedRegistryRevision(sha256: string) {
  const recovery = reviewed[sha256];
  return recovery && (recovery.revision ?? 1);
}

export function recoverRegistryPdf(pages: PdfPage[], sha256: string) {
  const recovery = reviewed[sha256];
  if (!recovery) return;
  const body = pages.slice(0, recovery.bodyThrough ?? pages.length);
  const signing = recovery.signing;
  // Add the visually verified date only to the legal evidence parser input.
  // The native text and its chunk content still come from the original.
  const evidencePages = signing ? body.map((page) => page.number !== signing.page ? page : {
    ...page,
    lines: page.lines.map((line, i) => /^pada tanggal\b/i.test(line.text) &&
        /^diundangkan di\b/i.test(page.lines[i - 1]?.text ?? "")
      ? { ...line, text: `pada tanggal ${signing.date}` }
      : line),
  }) : body;
  return {
    body, evidencePages, signing, reviewedLegal: recovery.legal, revision: recovery.revision ?? 1,
    omittedAnnex: body.length < pages.length ? { from: body.length + 1, through: pages.length } : null,
  };
}
