import { z } from "zod";
import { hasProduct, normalizeHs } from "../products";
import type { EvidenceSection } from "./legal";

export function parseTariffLabel(value: string) {
  const original = value.trim();
  const qualified = /^ex\.?\s+/i.test(original);
  const text = original.replace(/^ex\.?\s+/i, "");
  const pattern = /^\d{4}(?:\.\d{2}){1,3}(?:\.xx)+$/i.test(text);
  return { original, code: pattern ? null : normalizeHs(text), qualified, pattern };
}

const locator = z.object({
  productCodes: z.array(z.string()),
  original: z.string(),
  code: z.string(),
  edition: z.enum(["BTKI 2017", "BTKI 2022"]),
  description: z.string(),
  requirement: z.enum(["licensing", "duties", "restrictions", "certification", "documents", "inspection"]),
  row: z.string(),
  conditions: z.string(),
  qualified: z.boolean(),
  verifiedOn: z.iso.date().optional(),
});

export type ProductEvidence = z.infer<typeof locator>;
export const readProductEvidence = (raw: unknown) =>
  z.object({ productEvidence: locator }).safeParse(raw).data?.productEvidence;

export function quarantineDocumentCodes(text: string) {
  return /\bJenis dokumen yang diterbitkan:\s*(KT-\d+(?:\s*(?:,|atau)\s*KT-\d+)*)(?=\s*[.\n]|\s*$)/i.exec(text)?.[1];
}

type ReviewedRow = Omit<ProductEvidence, "productCodes" | "code" | "qualified"> & {
  annex?: string;
  article?: string;
  page: number;
  text: string;
};

const rubberRequirements = [
  { article: "4", page: 4, requirement: "licensing",
    text: "Pasal 4 ayat (1): SIR sebagaimana dimaksud dalam Pasal 2 hanya dapat diekspor oleh Eksportir Produsen SIR yang memiliki TPP SIR." },
  { article: "4", page: 4, requirement: "certification",
    text: "Pasal 4 ayat (2): SIR sebagaimana dimaksud pada ayat (1) harus memenuhi SNI 1903:2017." },
  { article: "7", page: 5, requirement: "documents",
    text: "Pasal 7 ayat (1): Pengajuan permohonan TPP SIR sebagaimana dimaksud dalam Pasal 6 ayat (1) dilakukan dengan mengunggah hasil pindai dokumen asli: a. NIB; dan b. SPPT SNI yang diterbitkan berdasarkan pemenuhan SIR terhadap SNI 1903:2017.\nPasal 7 ayat (5): TPP SIR sebagaimana dimaksud pada ayat (3) digunakan sebagai dokumen pelengkap pabean yang diwajibkan dalam penyampaian Pemberitahuan Pabean Ekspor kepada kantor pabean." },
] as const;

// Rows are only added from the pinned original reviewed against its rendered annex.
const palmDutyConditions = "Check the applicable reference price and subsequent changes, including PMK 68/2025. This excerpt records the tariff-line entry; current rates have not been verified.";
const furnitureConditions = "Confirm the national tariff line and the applicable exceptions in the signed regulations.";
const palmPriceCeilings = [680, 730, 780, 830, 880, 930, 980, 1030, 1080, 1130, 1180, 1230, 1280, 1330, 1380, 1430];
const amendedPalmRows = [
  [9, "6", "Crude Palm Oil (CPO)", ["1511.10.00"], [0, 3, 18, 33, 52, 74, 124, 148, 178, 201, 220, 240, 250, 260, 270, 280, 288]],
  [9, "10", "Crude Palm Olein", ["1511.90.42", "1511.90.49"], [0, 0, 0, 0, 0, 14, 60, 78, 99, 119, 138, 142, 148, 153, 159, 165, 170]],
  [9, "11", "Crude Palm Stearin", ["1511.90.41"], [0, 0, 0, 0, 0, 10, 53, 64, 88, 116, 134, 137, 143, 148, 154, 160, 164]],
  [10, "19", "RBD Palm Olein", ["1511.90.36", "1511.90.37", "1511.90.39"], [0, 0, 0, 2, 12, 26, 71, 88, 104, 118, 137, 140, 150, 160, 170, 180, 192]],
  [10, "20", "RBD Palm Oil", ["1511.90.20"], [0, 0, 0, 0, 5, 17, 61, 76, 91, 105, 108, 110, 118, 126, 134, 142, 151]],
  [10, "21", "RBD Palm Stearin", ["1511.90.31", "1511.90.32"], [0, 0, 0, 0, 4, 15, 56, 67, 84, 103, 105, 108, 114, 122, 129, 137, 146]],
  [10, "25", "RBD Palm Olein dalam kemasan bermerk dan dikemas dengan berat netto ≤25 kg", ["ex 1511.90.36"], [0, 0, 0, 0, 0, 0, 31, 33, 48, 61, 63, 65, 68, 71, 73, 75, 81]],
] as const;
const amendedPalmConditions = "Berlaku mulai 22 Oktober 2025. Gunakan Harga Referensi yang berlaku pada tanggal ekspor untuk memilih tarif bea keluar dalam US$/MT.";
const quarantineConditions = "Berlaku mulai 28 Februari 2025 untuk pengeluaran (ekspor), pada pos tarif yang tercantum. Konfirmasikan jenis dokumen yang sesuai dengan pengiriman kepada Badan Karantina Indonesia.";
const quarantineExportRows = [
  [331, "255", "0901.11.20", "Kopi Arabika, tidak digongseng dan tidak dihilangkan kafeinnya", "KT-1 atau KT-2"],
  [331, "256", "0901.11.30", "Kopi Robusta, tidak digongseng dan tidak dihilangkan kafeinnya", "KT-1 atau KT-2"],
  [331, "257", "0901.11.90", "Kopi lainnya, tidak digongseng dan tidak dihilangkan kafeinnya", "KT-1 atau KT-2"],
  [358, "492", "1511.10.00", "Minyak kelapa sawit mentah", "KT-1, KT-2 atau KT-4"],
  [359, "504", "1804.00.00", "Mentega, lemak dan minyak kakao", "KT-1, KT-2 atau KT-4"],
  [359, "505", "1805.00.00", "Bubuk kakao tanpa tambahan gula atau bahan pemanis lainnya", "KT-1, KT-2 atau KT-4"],
  [397, "784", "9403.60.90", "Perabotan kayu lainnya — lain-lain", "KT-1, KT-2 atau KT-4"],
] as const;
const coffeeExportLines = [
  ["0901.11.10", "Kopi tidak digongseng dan tidak dihilangkan kafeinnya, Arabika WIB atau Robusta OIB"],
  ["0901.11.90", "Lain-lain"],
] as const;

function coffeeRestrictionRows(page: number): ReviewedRow[] {
  return coffeeExportLines.map(([original, description], index) => ({
    annex: "Lampiran I", page, row: String(index + 1), original, description,
    edition: "BTKI 2017", requirement: "restrictions", verifiedOn: "2026-12-09",
    conditions: "Pos tarif historis. Pasal 2 dan Pasal 3 Permendag 109/2018 mengaitkan Lampiran I dengan penetapan Eksportir Terdaftar Kopi (ETK).",
    text: `Lampiran I: ${original} — ${description}. Ketentuan historis ekspor kopi oleh Eksportir Terdaftar Kopi (ETK).`,
  }));
}

const temporaryPalmBan = [
  ["1511.10.00", "Crude Palm Oil (CPO)"],
  ["1511.90.20", "Refined, Bleached and Deodorized Palm Oil (RBD Palm Oil)"],
  ["1511.90.36", "RBD Palm Olein dalam kemasan dengan berat netto tidak melebihi 25 kg"],
  ["1511.90.37", "RBD Palm Olein dengan bilangan iodin 55 atau lebih tetapi kurang dari 60"],
  ["1511.90.39", "RBD Palm Olein lainnya"],
] as const;

const reviewedRows: Record<string, ReviewedRow[]> = {
  "34fae785311379b1f4b526080fb6269f90f37cd487a32b5dfc68882d21b05eca": coffeeRestrictionRows(13),
  "93c23f10aa3f1d96de4c4372448ab25be5efa9f86063d29dc82d5f10fccae61e": coffeeRestrictionRows(9),
  "1b5a29acacbcadea7446a311aa197a084caecce83fe689ab2c156e23e40384eb": temporaryPalmBan.map(([original, description], index) => ({
    annex: "Lampiran", page: 7, row: String(index + 1), original, description,
    edition: "BTKI 2022", requirement: "restrictions", verifiedOn: "2026-12-09",
    conditions: "Larangan mulai 28 April 2022. Pasal 6 mengizinkan ekspor yang sudah mendapat nomor pendaftaran PEB paling lambat 27 April 2022. Permendag 30/2022 mencabut larangan mulai 23 Mei 2022.",
    text: `Lampiran: ${original} — ${description}. Larangan sementara ekspor (Pasal 2) dengan pengecualian pendaftaran PEB dalam Pasal 6.`,
  })),
  "1871004be501f437f7e5a8d3523bdcfd62b86c4be1ebecdd4788b3c5a9f9abb8": [
    {
      article: "2", page: 6, row: "Pasal 2 ayat (2), (4), dan (6), PDF pp. 5–6", original: "ex 4011.10.00",
      edition: "BTKI 2022", requirement: "certification", verifiedOn: "2026-12-07",
      description: "Ban mobil penumpang — SNI 98:2019 dan lingkup pemasaran di Indonesia",
      conditions: "Pasal 2 ayat (6) membatasi pemberlakuan pada ban yang dipasarkan di Indonesia. Ketentuan ini tidak menetapkan persyaratan sertifikasi ekspor.",
      text: "Pasal 2 ayat (2) huruf a dan ayat (4) huruf a (PDF p. 5): SNI 98:2019 untuk ban mobil penumpang, antara lain ex. 4011.10.00. Pasal 2 ayat (6) (PDF p. 6): Ban tersebut merupakan hasil produksi dalam negeri dan/atau impor yang dipasarkan di dalam wilayah Negara Kesatuan Republik Indonesia.",
    },
  ],
  "482f60590d73f64ba0ad2366d0fc34d670f6b4cc1cee3a500d9fd58be047dce0":
    quarantineExportRows.map(([page, row, original, description, documents]) => ({
      annex: "Lampiran", page, row, original, description, edition: "BTKI 2022", requirement: "inspection",
      verifiedOn: "2026-12-07", conditions: quarantineConditions,
      text: `Lampiran III.B — Daftar Jenis Komoditas Wajib Periksa Karantina Tumbuhan, Pengeluaran (Ekspor). Baris ${row}: ${description} | HS ${original} | Jenis dokumen yang diterbitkan: ${documents}. ${quarantineConditions}`,
    })),
  "8ce0423fc9fc0b00d50ec713f64f2c7b4fc8fbbbc1f7cbc133d9e230d9da73d0": amendedPalmRows.flatMap(
    ([page, row, description, codes, rates]) => codes.map((original): ReviewedRow => {
      const exception = row === "25"
        ? " Khusus kemasan bermerk dengan berat netto ≤25 kg. Pasal 9 menetapkan bahwa daftar mereknya ditentukan oleh Menteri Perdagangan."
        : row === "19" && original === "1511.90.36"
          ? " Untuk kemasan bermerk dengan berat netto ≤25 kg, lihat baris 25."
          : "";
      const schedule = [
        `≤${palmPriceCeilings[0]}: ${rates[0]}`,
        ...palmPriceCeilings.slice(1).map((upper, index) => `>${palmPriceCeilings[index]}–${upper}: ${rates[index + 1]}`),
        `>${palmPriceCeilings.at(-1)}: ${rates.at(-1)}`,
      ].join(", ");
      const conditions = amendedPalmConditions + exception;
      return {
        annex: "Lampiran C", page, row, original, edition: "BTKI 2022", description, requirement: "duties",
        verifiedOn: "2026-12-07", conditions,
        text: `Lampiran C — Tarif Bea Keluar Kelapa Sawit, CPO, dan Produk Turunannya. Baris ${row}: ${description} | HS ${original}. ${conditions}\nHarga Referensi (USD) → tarif bea keluar (US$/MT): ${schedule}.`,
      };
    }),
  ),
  "1aae39738025e45c5a2020417f54e36eff0b936b4d1ef92f18aefa42a23479aa": [
    { annex: "Lampiran C", page: 15, row: "6", original: "1511.10.00", edition: "BTKI 2022",
      description: "Crude Palm Oil (CPO)", requirement: "duties", conditions: palmDutyConditions,
      text: "BESARAN TARIF BEA KELUAR ATAS BARANG EKSPOR BERUPA KELAPA SAWIT, CRUDE PALM OIL (CPO), DAN PRODUK TURUNANNYA\n6. Crude Palm Oil (CPO) | 1511.10.00" },
    { annex: "Lampiran C", page: 16, row: "18", original: "1511.90.20", edition: "BTKI 2022",
      description: "RBD Palm Oil", requirement: "duties", conditions: palmDutyConditions,
      text: "BESARAN TARIF BEA KELUAR ATAS BARANG EKSPOR BERUPA KELAPA SAWIT, CRUDE PALM OIL (CPO), DAN PRODUK TURUNANNYA\n18. RBD Palm Oil | 1511.90.20" },
    { annex: "Lampiran C", page: 16, row: "23", original: "ex 1511.90.36", edition: "BTKI 2022",
      description: "RBD Palm Olein dalam kemasan bermerk dan dikemas dengan berat netto ≤25 kg",
      requirement: "duties", conditions: "The ex entry applies only to branded packaging with net weight no greater than 25 kg. " + palmDutyConditions,
      text: "BESARAN TARIF BEA KELUAR ATAS BARANG EKSPOR BERUPA KELAPA SAWIT, CRUDE PALM OIL (CPO), DAN PRODUK TURUNANNYA\n23. RBD Palm Olein dalam kemasan bermerk dan dikemas dengan berat netto ≤ 25 kg | ex 1511.90.36" },
  ],
  "b292a552838705c8cac0d37f76f6bc706e5c13ed0e11d13da2b72ebaa3c81f7a": [
    ...[
      ["4001.22.10", "a–b", "SIR 10 dan SIR 10CV/VK"],
      ["4001.22.20", "c–d", "SIR 20 dan SIR 20CV/VK"],
      ["4001.22.30", "e–f", "SIR 3L dan SIR 3WF"],
      ["4001.22.40", "g", "SIR 3CV"],
      ["4001.22.60", "h", "SIR 5"],
      ["ex. 4001.22.90", "i", "SIR LoV"],
    ].flatMap(([original, row, grade]) => rubberRequirements.map((provision): ReviewedRow => ({
      ...provision, row: "Pasal 2 huruf " + row + " (PDF p. 4)", original, edition: "BTKI 2022",
      description: "Technically Specified Natural Rubber — " + grade,
      conditions: "Pasal 2 limits coverage to the listed SIR grades. For re-exports, samples and exhibitions, see Pasal 13 as amended by Permendag 26/2026. Pasal 7(2) provides a filing exception for documents already available through the integrated system.",
      text: provision.text + "\nPasal 2 | " + original + " | " + grade,
    }))),
  ],
  "de630d8b40fd4316f72f5e2bf5d3813ffac3ca81114408e8b914d3d53981d1f1": [
    { annex: "Lampiran III", page: 510, row: "383", original: "9403.60.10", edition: "BTKI 2022",
      description: "Perabotan kayu lainnya — Fume cupboards", requirement: "certification", conditions: furnitureConditions,
      text: "PRODUK INDUSTRI KEHUTANAN YANG DIWAJIBKAN DOKUMEN BUKTI PENJAMINAN LEGALITAS KAYU DAN PRODUK KAYU DENGAN TUJUAN EKSPOR (DOKUMEN V-LEGAL)\n383. 9403.60.10 | Fume cupboards" },
    { annex: "Lampiran III", page: 510, row: "384", original: "9403.60.90", edition: "BTKI 2022",
      description: "Perabotan kayu lainnya — Lain-lain", requirement: "certification", conditions: furnitureConditions,
      text: "PRODUK INDUSTRI KEHUTANAN YANG DIWAJIBKAN DOKUMEN BUKTI PENJAMINAN LEGALITAS KAYU DAN PRODUK KAYU DENGAN TUJUAN EKSPOR (DOKUMEN V-LEGAL)\n384. 9403.60.90 | Lain-lain" },
  ],
};

export function reviewedProductSections(sha256: string): EvidenceSection[] {
  return (reviewedRows[sha256] ?? []).flatMap(({ annex, article, page, text, ...row }) => {
    const { code, qualified } = parseTariffLabel(row.original);
    const parent = code?.slice(0, 6);
    if (!code || !parent || !hasProduct(parent)) return [];
    return [{
      annex, article, heading: row.description,
      parts: [{ page, original: text, text, atomic: true }],
      productEvidence: { ...row, code, qualified, productCodes: [parent, ...(code.length > 6 ? [code] : [])] },
    }];
  });
}
