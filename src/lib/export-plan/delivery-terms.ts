import { z } from "zod";

export const tradeTerms = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"] as const;
export const tradeTermSchema = z.enum(tradeTerms);
export type TradeTerm = z.infer<typeof tradeTermSchema>;
const termPattern = new RegExp(`\\b(?:${tradeTerms.join("|")})\\b`, "g");
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const namedDate = /\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(20\d{2})\b/gi;
const monthFirst = /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(20\d{2})\b/gi;

export function termsIn(line: string) {
  return [...new Set(line.toUpperCase().match(termPattern) ?? [])].flatMap(code => {
    const term = tradeTermSchema.safeParse(code);
    return term.success ? [term.data] : [];
  });
}

export function datesIn(line: string) {
  const iso = line.match(/\b20\d{2}-\d{2}-\d{2}\b/g) ?? [];
  const normalize = (day: string, month: string, year: string) =>
    `${year}-${String(months.findIndex(item => item.toLowerCase() === month.slice(0, 3).toLowerCase()) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
  const dayFirstDates = [...line.matchAll(namedDate)].map(([, day, month, year]) => normalize(day, month, year));
  const monthFirstDates = [...line.matchAll(monthFirst)].map(([, month, day, year]) => normalize(day, month, year));
  return [...new Set([...iso, ...dayFirstDates, ...monthFirstDates])].filter(date => z.iso.date().safeParse(date).success);
}

export function oneCandidate<T>(values: T[], fallback: T) {
  const candidates = [...new Set(values)];
  return candidates.length === 1 ? candidates[0] : fallback;
}
