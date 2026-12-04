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
  edition: z.literal("BTKI 2022"),
  description: z.string(),
  requirement: z.enum(["licensing", "duties", "restrictions", "certification", "documents"]),
  row: z.string(),
  conditions: z.string(),
  qualified: z.boolean(),
});

export type ProductEvidence = z.infer<typeof locator>;
export const readProductEvidence = (raw: unknown) =>
  z.object({ productEvidence: locator }).safeParse(raw).data?.productEvidence;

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
const reviewedRows: Record<string, ReviewedRow[]> = {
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
