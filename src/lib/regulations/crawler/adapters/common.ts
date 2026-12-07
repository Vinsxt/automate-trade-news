import { officialDate, parseLegalDate } from "../../validity/dates";
import { amendmentTitleReference, instrumentKey } from "../../validity/relationships";
import { titleText } from "../filters";
import type { DiscoveredDocument, LegalRelationship } from "../types";

const instrumentTypes = new Map(Object.entries({
  "peraturan menteri perdagangan": "Permendag",
  "peraturan menteri keuangan": "PMK",
  "peraturan menteri perindustrian": "Permenperin",
  "peraturan pemerintah": "PP",
  "peraturan presiden": "Perpres",
  "peraturan badan karantina indonesia": "Perbarantin",
  "peraturan badan karantina indonesia republik indonesia": "Perbarantin",
  "undang-undang": "UU",
}));

export function legislation(raw: Record<string, string>, pdfLinks: string[], relationships: LegalRelationship[], description?: string): DiscoveredDocument | undefined {
  const title = raw.judul;
  if (!title) return undefined;
  const form = raw.bentuk || raw["jenis / bentuk peraturan"];
  const abbreviation = raw["bentuk singkat"] || raw["singkatan jenis / bentuk peraturan"];
  const type = instrumentTypes.get(form?.toLowerCase()) ||
    (abbreviation && !/^permen$/i.test(abbreviation) ? abbreviation : form);
  const year = Number(raw.tahun || /\btahun\s+(\d{4})\b/i.exec(title)?.[1]);
  const authority = (raw["t.e.u."] || raw["t.e.u. badan/pengarang"])?.replace(/^indonesia\s*[,.:]\s*/i, "");
  const combined = raw["tanggal penetapan / pengundangan"]?.split(/\s+\/\s+/);
  const inferred = amendmentTitleReference(title);
  if (inferred && !relationships.some((item) => item.type === "amends" && instrumentKey(item.identifier) === instrumentKey(inferred.identifier))) {
    relationships = [...relationships, inferred];
  }
  return {
    category: "legislation", title, type, authority,
    number: raw.nomor || raw["nomor peraturan"],
    year: Number.isInteger(year) && year > 0 && year <= 9999 ? year : undefined,
    subject: raw.subjek, description,
    enactedOn: parseLegalDate(raw["tanggal penetapan"] ?? combined?.[0]) ?? undefined,
    promulgatedOn: parseLegalDate(raw["tanggal pengundangan"] ?? combined?.[1]) ?? undefined,
    effectiveOn: parseLegalDate(raw["tanggal mulai berlaku"] ?? raw["tanggal berlaku"]) ?? undefined,
    expiresOn: parseLegalDate(raw["tanggal berakhir"] ?? raw["tanggal kedaluwarsa"]) ?? undefined,
    publishedOn: officialDate(raw["tanggal publikasi"] ?? raw["tanggal unggah"]) ?? undefined,
    updatedOn: officialDate(raw["tanggal pembaruan"] ?? raw["terakhir diperbarui"]) ?? undefined,
    legalStatus: raw["status peraturan"] || raw.status,
    raw, pdfLinks, relationships,
  };
}

export function relationshipType(label: string): LegalRelationship["type"] | undefined {
  const value = titleText(label).toLowerCase().replace(/:$/, "").trim();
  if (value === "mengubah" || value === "mengubah sebagian") return "amends";
  if (value === "diubah" || value === "diubah dengan" || value === "diubah sebagian") return "amended_by";
  if (value === "mencabut" || value === "mencabut sebagian") return "revokes";
  if (value === "dicabut" || value === "dicabut dengan" || value === "dicabut sebagian") return "revoked_by";
  if (value === "mengganti" || value === "menggantikan") return "replaces";
  if (value === "diganti" || value === "diganti dengan" || value === "digantikan oleh") return "replaced_by";
  if (value === "melaksanakan") return "implements";
  if (value === "dasar hukum" || value === "merujuk") return "references";
}
