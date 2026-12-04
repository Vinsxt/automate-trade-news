import type { ProductEvidence } from "./product-evidence";
import { cleanText, type PdfPage } from "./extract-pdf";

export type EvidencePart = {
  original: string;
  text: string;
  page?: number;
  marker?: string;
  atomic?: boolean;
};

export type EvidenceSection = {
  parts: EvidencePart[];
  chapter?: string;
  article?: string;
  annex?: string;
  heading?: string;
  anchor?: string;
  question?: string;
  explanation?: string;
  productEvidence?: ProductEvidence;
  links?: { title: string; url: string }[];
};

const article = /^(?:Pasal|PASAL|pasal)\s+(\d+(?:[A-Z]{1,3}|\s[A-Z](?![A-Za-z]))?|[IVXLCDM]+)(?=\s|$)(?!\s+(?:ayat|Ayat|AYAT|huruf|Huruf|HURUF|angka|Angka|ANGKA)\b)(?:\s+(?=[A-Z(]).*)?$/;
const chapter = /^BAB\s*[IVXLCDM\d]+\b/i;
const annex = /^LAMPIRAN(?:\s+[IVXLCDM\d]+)?(?:\s+(?=PERATURAN|KEPUTUSAN).*)?$/i;
const section = /^(?:Bagian\s+\w+|Paragraf\s+\d+|Ketentuan (?:Peralihan|Penutup)|Penjelasan(?:\s+(?:Umum|Pasal Demi Pasal))?)$/i;
const numbered = /^((?:ayat\s+)?\(\s*\d+[a-z]?\s*\)|(?:huruf\s+)?[a-z]\.\s|(?:angka\s+)?\d+[a-z]?\.\s)/i;
const marginNumber = /^[-–]\s*\d+\s*[-–]$/;
const tableHeader = /\b(?:pos tarif|kode\s+h\.?s\.?|hs\s*code|uraian barang)\b/i;
const hs = /\b(?:\d{4}(?:\.\d{2}){1,3}|\d{2}\.\d{2}(?:\.\d{2}){0,3})\b/;

export function parseLegalPages(pages: PdfPage[]) {
  const sections: EvidenceSection[] = [];
  const tablePages: number[] = [];
  const ocrPages: number[] = [];
  const recurring = new Map<string, number>();
  for (const page of pages) {
    for (const text of new Set([page.lines[0]?.text, page.lines.at(-1)?.text])) {
      if (text && /^(?:www\.|https?:\/\/|jdih\.)\S+$/i.test(text.trim())) recurring.set(text, (recurring.get(text) ?? 0) + 1);
    }
  }
  let current: EvidenceSection = { parts: [] };
  let skipTableContinuation = false;
  function next(location: Omit<EvidenceSection, "parts">) {
    if (current.parts.length) sections.push(current);
    current = { ...location, parts: [] };
  }
  for (const page of pages) {
    if (page.needsOcr) {
      ocrPages.push(page.number);
      next({});
      continue;
    }
    const wideRows = page.lines.filter((line) => line.columns.length >= 2 && line.columns.some((cell) => hs.test(cell))).length;
    const annexHeading = page.lines.slice(0, 8).map((line) => cleanText(line.text)).find((line) => annex.test(line));
    const explicitTable = page.lines.some((line) => line.columns.length >= 2 && tableHeader.test(line.text));
    const startsProse = page.lines.slice(0, 6).some((line) => article.test(cleanText(line.text)) || chapter.test(cleanText(line.text)) || annex.test(cleanText(line.text)));
    if (startsProse) skipTableContinuation = false;
    if (explicitTable || wideRows > 0 || skipTableContinuation) {
      tablePages.push(page.number);
      skipTableContinuation = true;
      next({ annex: annexHeading ?? current.annex });
      continue;
    }

    for (const [i, line] of page.lines.entries()) {
      const text = cleanText(line.text);
      const margin = i === 0 || i === page.lines.length - 1;
      if (!text || (margin && (((marginNumber.test(text) || text === String(page.number)) && page.lines.length >= 3) || (recurring.get(line.text) ?? 0) >= 2))) continue;
      const articleNumber = article.exec(text)?.[1];
      if (annex.test(text)) next({ annex: text, heading: text });
      else if (chapter.test(text)) {
        const title = cleanText(page.lines[i + 1]?.text ?? "");
        next({ chapter: /^[\p{Lu}\d ,()/-]+$/u.test(title) ? `${text} ${title}` : text, annex: current.annex, explanation: current.explanation });
      } else if (section.test(text)) next({ chapter: current.chapter, annex: current.annex, heading: text,
        explanation: /^Penjelasan/i.test(text) ? text : current.explanation });
      else if (articleNumber) next({ chapter: current.chapter, heading: current.heading, annex: current.annex, explanation: current.explanation, article: articleNumber.replace(/\s+/g, "") });
      const marker = numbered.exec(text)?.[1].trim();
      const previous = current.parts.at(-1);
      const part = marker || !previous || previous.page !== page.number || line.gapBefore;
      if (part) current.parts.push({ text, original: line.text, page: page.number, marker });
      else {
        previous.text += (previous.original.endsWith("\u00ad") ? "" : " ") + text;
        previous.original += `\n${line.text}`;
      }
    }
  }
  next({});
  return { sections, tablePages, ocrPages };
}
