import { z } from "zod";
import { titleText } from "../filters";
import type { DiscoveredDocument, LegalRelationship } from "../types";

const months = [
  ["januari", "january"], ["februari", "february"], ["maret", "march"], ["april"], ["mei", "may"],
  ["juni", "june"], ["juli", "july"], ["agustus", "august"], ["september"], ["oktober", "october"],
  ["november"], ["desember", "december"],
];
const date = z.iso.date();

function legalDate(value?: string) {
  const text = value?.trim() ?? "";
  if (date.safeParse(text).success) return text;
  const match = /^(\d{1,2}) ([a-z]+) (\d{4})$/i.exec(text);
  if (!match) return undefined;
  const month = months.findIndex((names) => names.includes(match[2].toLowerCase()));
  if (month < 0) return undefined;
  const iso = `${match[3]}-${String(month + 1).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  return date.safeParse(iso).success ? iso : undefined;
}

const instrumentTypes = new Map(Object.entries({
  "peraturan menteri perdagangan": "Permendag",
  "peraturan menteri keuangan": "PMK",
  "peraturan pemerintah": "PP",
  "peraturan presiden": "Perpres",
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
  return {
    category: "legislation", title, type, authority,
    number: raw.nomor || raw["nomor peraturan"],
    year: Number.isInteger(year) && year > 0 && year <= 9999 ? year : undefined,
    subject: raw.subjek, description,
    enactedOn: legalDate(raw["tanggal penetapan"] ?? raw["tanggal penetapan / pengundangan"]?.split("/")[0]),
    promulgatedOn: legalDate(raw["tanggal pengundangan"] ?? raw["tanggal penetapan / pengundangan"]?.split("/")[1]),
    effectiveOn: legalDate(raw["tanggal berlaku"]),
    legalStatus: raw["status peraturan"] || raw.status,
    raw, pdfLinks, relationships,
  };
}

export function relationshipType(label: string): LegalRelationship["type"] | undefined {
  const value = titleText(label).toLowerCase().replace(/:$/, "").trim();
  if (value === "mengubah") return "amends";
  if (value === "diubah" || value === "diubah dengan") return "amended_by";
  if (value === "mencabut" || value === "mencabut sebagian") return "revokes";
  if (value === "dicabut" || value === "dicabut dengan" || value === "dicabut sebagian") return "revoked_by";
  if (value === "mengganti") return "replaces";
  if (value === "diganti" || value === "diganti dengan") return "replaced_by";
  if (value === "melaksanakan") return "implements";
  if (value === "dasar hukum" || value === "merujuk") return "references";
}
