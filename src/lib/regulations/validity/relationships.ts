import type { LegalRelationship } from "../crawler/types";

export type ProvisionChange = {
  operation: "amend" | "remove" | "insert" | "replace" | "expire" | "transition";
  article?: string;
  paragraph?: string;
  annex?: string;
  qualifier?: string;
  effectiveOn?: string;
  expiresOn?: string;
};

const instrument = /\b(Peraturan Menteri Perdagangan|Peraturan Menteri Keuangan|Peraturan Menteri Perindustrian|Permendag|PMK|Permenperin|Peraturan Pemerintah|PP|Peraturan Presiden|Perpres|Peraturan Badan Karantina Indonesia(?: Republik Indonesia)?|Perbarantin|Undang[- ]Undang|UU)\s+(?:(?:Nomor|No\.?)\s*)?(\d+(?:\/[\w.\/-]+)?)\s*(?:Tahun\s+(\d{4})|\/(\d{4}))/i;
const types: Record<string, string> = {
  "peraturan menteri perdagangan": "permendag", "peraturan menteri keuangan": "pmk",
  "peraturan menteri perindustrian": "permenperin",
  "peraturan pemerintah": "pp", "peraturan presiden": "perpres", "undang-undang": "uu", "undang undang": "uu",
  "peraturan badan karantina indonesia": "perbarantin", "peraturan badan karantina indonesia republik indonesia": "perbarantin",
};

export function instrumentReference(text: string) {
  const match = instrument.exec(text);
  if (!match || /[\w/]/.test(text.charAt(match.index + match[0].length))) return;
  return match[0];
}

export function instrumentKey(identifier: string) {
  const match = instrument.exec(identifier);
  if (!match) return null;
  const type = match[1].toLowerCase();
  const year = match[3] ?? match[4];
  const number = match[2].toLowerCase();
  return `${types[type] ?? type}:${number.endsWith(`/${year}`) ? number.slice(0, -5) : number}:${year}`;
}

export function amendmentTitleReference(title: string): LegalRelationship | undefined {
  const reference = /\bperubahan(?:\s+ke[\p{L}-]+)?\s+atas\s+(.+)$/iu.exec(title)?.[1];
  if (reference && instrumentKey(reference)) return {
    identifier: reference, type: "amends", scope: "partial", locator: "Judul", evidence: title,
  };
}

export function relationshipScope(relation: LegalRelationship) {
  if (relation.scope) return relation.scope;
  if (/sebagian/i.test(relation.locator) || relation.type === "amends" || relation.type === "amended_by") return "partial";
  if (["revokes", "revoked_by", "replaces", "replaced_by"].includes(relation.type)) return "document";
  return "unknown";
}

// Only a direct operative formulation, after the cited provision and law, is accepted.
export function scopedRepealFromNote(note: string): LegalRelationship | undefined {
  const match = /^(Ketentuan mengenai .+?)\s+(Peraturan (?:Menteri Perdagangan|Menteri Keuangan) Nomor \d+ Tahun \d{4})\b.*\bdicabut dan dinyatakan tidak berlaku\.?$/i.exec(note);
  if (!match) return;
  const provisions: ProvisionChange[] = [];
  const article = /\bPasal\s+(\d+[A-Z]?)(?:\s+ayat\s+\((\d+)\))?/i.exec(match[1]);
  const annex = /\bLampiran\s+([IVXLCDM]+)\b/i.exec(match[1]);
  const qualifier = /^Ketentuan mengenai (.+?)\s+sebagaimana/i.exec(match[1])?.[1];
  if (article) provisions.push({ operation: "remove", article: article[1], paragraph: article[2], qualifier });
  if (annex) provisions.push({ operation: "remove", annex: annex[1], qualifier: match[1] });
  if (provisions.length) return {
    type: "revokes", scope: "partial", identifier: match[2], locator: "Abstrak / Catatan", evidence: note, provisions,
  };
}
