import { cleanText, type PdfPage } from "../documents/extract-pdf";
import { parseLegalDate } from "./dates";
import type { LegalRelationship } from "../crawler/types";
import { amendmentTitleReference, instrumentKey, type ProvisionChange } from "./relationships";

const date = "(\\d{1,2} [a-z]+ \\d{4})";
const explicitStart = new RegExp(`\\bPeraturan (?:Menteri(?: [A-Z][a-z]+)?|Pemerintah|Presiden) ini mulai berlaku pada tanggal ${date}\\b`, "gi");
const signedEnactment = new RegExp(`\\bDitetapkan di [^.!?]{1,80}? pada tanggal ${date}\\b`, "i");
const signedExpiration = new RegExp(`\\bPeraturan (?:Menteri(?: [A-Z][a-z]+)?|Pemerintah|Presiden) ini berlaku sampai dengan tanggal ${date}\\b`, "i");
const signedDate = new RegExp(`\\bDiundangkan di [^.!?]{1,80}? pada tanggal ${date}\\b`, "i");

export function legalPdfEvidence(title: string, pages: PdfPage[], tablePages: number[]) {
  const withheld = new Set(tablePages);
  const body: string[] = [];
  const offsets: { number: number; start: number }[] = [];
  let length = 0;
  for (const page of pages) {
    if (page.needsOcr) continue;
    const lines = page.lines.map((line) => cleanText(line.text)).filter((line) => !/^[-–]\s*\d+\s*[-–]$/.test(line));
    const annex = lines.findIndex((line) => /^LAMPIRAN(?:\s+[IVXLCDM]+)?(?:\s+PERATURAN.*)?$/i.test(line));
    if (withheld.has(page.number) && annex < 0) break;
    const text = (annex < 0 ? lines : lines.slice(0, annex)).join(" ").replace(/\s+/g, " ");
    offsets.push({ number: page.number, start: length });
    length += text.length + 1;
    body.push(text);
    if (annex >= 0) break;
  }
  const text = body.join(" ");
  const pageAt = (index: number) => offsets.findLast((entry) => entry.start <= index)?.number;
  const promulgation = signedDate.exec(text);
  const otherDates = ([
    ["enactedOn", signedEnactment.exec(text)],
    ["promulgatedOn", promulgation],
    ["expiresOn", signedExpiration.exec(text)],
  ] as const).flatMap(([field, match]) => {
    const value = parseLegalDate(match?.[1]);
    return match && value ? [{ field, value, page: pageAt(match.index), wording: match[0] }] : [];
  });
  const starts = [...text.matchAll(explicitStart)].flatMap((match) => {
    const effectiveOn = parseLegalDate(match[1]);
    return effectiveOn ? [{ effectiveOn, page: pageAt(match.index), wording: match[0] }] : [];
  });
  const startsOnPromulgation = /\bPeraturan (?:Menteri(?: [A-Z][a-z]+)?|Pemerintah|Presiden) ini mulai berlaku pada tanggal diundangkan\b/i.exec(text);
  if (startsOnPromulgation && promulgation) {
    const effectiveOn = parseLegalDate(promulgation[1]);
    if (effectiveOn) starts.push({ effectiveOn, page: pageAt(startsOnPromulgation.index), wording: startsOnPromulgation[0] + ". " + promulgation[0] });
  }
  const effectiveOn = new Set(starts.map((start) => start.effectiveOn)).size === 1 ? starts[0]?.effectiveOn : undefined;
  const parent = amendmentTitleReference(title);
  const relationships: LegalRelationship[] = [];
  const amendment = /^.*?\bPasal I\s+(?=Peraturan\b|Ketentuan Pasal\b)(.*?)\bPasal II\b/i.exec(text)?.[1];
  if (parent && amendment) {
    const patterns: { regex: RegExp; changes: (match: RegExpMatchArray) => ProvisionChange[] }[] = [
      { regex: /\bdisisipkan \d+ \([^)]+\) pasal,? (?:yakni|yaitu) ((?:Pasal \d+[A-Z]?(?:,? dan |, )?)+)/gi,
        changes: (match) => [...match[1].matchAll(/Pasal (\d+[A-Z]?)/gi)].map((article) => ({ operation: "insert", article: article[1] })) },
      { regex: /\bKetentuan Pasal (\d+[A-Z]?)(?: ayat \((\d+[a-z]?)\))? (diubah|dihapus)\b/gi,
        changes: (match) => [{ operation: match[3].toLowerCase() === "dihapus" ? "remove" : "amend", article: match[1], paragraph: match[2] }] },
      { regex: /\bKetentuan Pasal (\d+[A-Z]?) (Peraturan [^;]{1,350}?), diubah sehingga berbunyi\b/gi,
        changes: (match) => instrumentKey(match[2]) === instrumentKey(parent.identifier) ? [{ operation: "amend", article: match[1] }] : [] },
      { regex: /\bKetentuan ((?:Lampiran [IVXLCDM]+(?:,? dan |, )?)+) Peraturan [^.]{1,800}? diubah sehingga menjadi\b/gi,
        changes: (match) => [...match[1].matchAll(/Lampiran ([IVXLCDM]+)/gi)].map((annex) => ({ operation: "replace", annex: annex[1] })) },
    ];
    const start = text.indexOf(amendment);
    for (const { regex, changes } of patterns) {
      for (const match of amendment.matchAll(regex)) {
        const provisions = changes(match).map((change) => ({ ...change, effectiveOn }));
        if (!provisions.length) continue;
        const first = pageAt(start + match.index);
        const last = pageAt(start + match.index + match[0].length - 1);
        relationships.push({ ...parent, locator: `Pasal I, PDF ${first}${last !== first ? `–${last}` : ""}`,
          evidence: match[0], provisions });
      }
    }
  }
  const review: ProvisionChange[] = [];
  for (const match of text.matchAll(/\b(?:Ketentuan )?Pasal (\d+[A-Z]?)(?: ayat \((\d+[a-z]?)\))? berlaku sampai dengan tanggal (\d{1,2} [a-z]+ \d{4})\b/gi)) {
    const expiresOn = parseLegalDate(match[3]);
    if (expiresOn) review.push({ operation: "expire", article: match[1], paragraph: match[2], expiresOn });
  }
  if (/\bKETENTUAN PERALIHAN\b/.test(text)) review.push({ operation: "transition" });
  return { starts, otherDates, relationships, review };
}
